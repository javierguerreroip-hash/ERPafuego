import type {
  PagoImpuestoInput,
  ParametrosImpuestosInput,
  ReporteImpuestosDTO,
  VentaImpuestoDTO,
} from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { hoyColombia } from '../cartera/cartera.calculations.js';
import { bimestreDe, consumoIncluido, liquidarBimestre } from './impuestos.calculations.js';

async function leerParametros(anio: number): Promise<ParametrosImpuestosInput | null> {
  const fila = await prisma.impuestoParametros.findUnique({ where: { anio } });
  if (!fila) return null;
  return {
    uvt: Number(fila.uvt),
    icaPorMil: Number(fila.icaPorMil),
    tramos: fila.tramos as ParametrosImpuestosInput['tramos'],
    fechas: fila.fechas as string[],
    nota: fila.nota,
  };
}

export async function getReporte(anio: number): Promise<ReporteImpuestosDTO> {
  const hoy = hoyColombia().toISOString().slice(0, 10);
  const parametros = await leerParametros(anio);
  if (!parametros) return { anio, hoy, parametros, bimestres: [] };

  const [eventos, pagos, impuestoConsumo] = await Promise.all([
    prisma.evento.findMany({
      where: {
        fecha: { gte: new Date(`${anio}-01-01T00:00:00.000Z`), lte: new Date(`${anio}-12-31T23:59:59.999Z`) },
      },
      include: { cliente: true, taxRate: true },
      orderBy: { fecha: 'asc' },
    }),
    prisma.impuestoPago.findMany({ where: { anio } }),
    prisma.taxRate.findFirst({
      where: { active: true, name: { contains: 'consumo', mode: 'insensitive' } },
    }),
  ]);
  if (!impuestoConsumo) {
    throw new HttpError(409, 'Falta el "Impuesto al Consumo" activo en Parámetros Fiscales');
  }
  const tarifaConsumo = Number(impuestoConsumo.rate);

  const bimestres = parametros.fechas.map((fechaLimite, i) => {
    const bimestre = i + 1;
    const ventas: VentaImpuestoDTO[] = eventos
      .filter((e) => bimestreDe(e.fecha) === bimestre)
      .map((e) => {
        const base = Number(e.valorAntesImpuestos);
        const impuesto = Math.round((Number(e.valorDespuesImpuestos) - base) * 100) / 100;
        const impuestoNombre = e.taxRate?.name ?? null;
        return {
          eventoId: e.id,
          fecha: e.fecha.toISOString(),
          clienteNombre: e.cliente.name,
          base,
          impuestoNombre,
          impuesto,
          consumoIncluido: consumoIncluido({ base, impuesto, impuestoNombre }, tarifaConsumo),
          porRealizar: e.fecha.toISOString().slice(0, 10) > hoy,
        };
      });
    const pago = pagos.find((p) => p.bimestre === bimestre);
    return {
      bimestre,
      fechaLimite,
      porPagar: liquidarBimestre(ventas.filter((v) => !v.porRealizar), parametros, tarifaConsumo),
      proyectado: liquidarBimestre(ventas, parametros, tarifaConsumo),
      ventasSinImpuesto: ventas.filter((v) => v.impuesto <= 0).length,
      ventas,
      pago: pago
        ? { fecha: pago.fecha.toISOString(), valor: Number(pago.valor), registradoPor: pago.registradoPor }
        : null,
    };
  });

  return { anio, hoy, parametros, bimestres };
}

export async function guardarParametros(anio: number, input: ParametrosImpuestosInput) {
  await prisma.impuestoParametros.upsert({
    where: { anio },
    create: { anio, ...input },
    update: input,
  });
}

export async function marcarPago(anio: number, bimestre: number, input: PagoImpuestoInput, userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  if (!user) throw new HttpError(401, 'Usuario no encontrado');
  const data = { fecha: new Date(input.fecha), valor: input.valor, registradoPor: user.name };
  await prisma.impuestoPago.upsert({
    where: { anio_bimestre: { anio, bimestre } },
    create: { anio, bimestre, ...data },
    update: data,
  });
}

export async function quitarPago(anio: number, bimestre: number) {
  const pago = await prisma.impuestoPago.findUnique({ where: { anio_bimestre: { anio, bimestre } } });
  if (!pago) throw new HttpError(404, 'Ese bimestre no está marcado como pagado');
  await prisma.impuestoPago.delete({ where: { id: pago.id } });
}
