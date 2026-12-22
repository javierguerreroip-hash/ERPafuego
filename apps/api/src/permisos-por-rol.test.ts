import { beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';

// Etapa C · C5 (2026-12-17): pruebas de la matriz de permisos de la ficha 08.
// Recorre TODAS las rutas reales del servidor y ejecuta solo sus guardas de
// acceso (requireAuth / requireRole) con cada rol — nunca llega al handler ni
// a la base de datos. Así, una ruta nueva sin la guarda correcta hace fallar
// la prueba.

const ROLES = ['ADMINISTRADOR', 'OPERACION', 'VENTAS', 'COCINA_NOMINA', 'CONSULTA'] as const;
type Rol = (typeof ROLES)[number];

interface RutaProbada {
  prefijo: string;
  metodo: string;
  ruta: string;
  guardas: ((req: Request, res: Response, next: () => void) => void)[];
}

// Routers montados en routes/index.ts que NO se prueban aquí: tienen su
// propia autenticación (login, salud del servicio, clave de la integración).
const SIN_GUARDA_DE_ROL = new Set(['health', 'auth', 'integraciones']);

let rutas: RutaProbada[] = [];
let secreto = '';

function recorrerRouter(prefijo: string, router: { stack: any[] }): RutaProbada[] {
  const resultado: RutaProbada[] = [];
  // Guardas de nivel router (router.use) que se ejecutan antes de cada ruta.
  const guardasDelRouter: RutaProbada['guardas'] = [];
  for (const capa of router.stack) {
    if (!capa.route) {
      guardasDelRouter.push(capa.handle);
      continue;
    }
    // En una ruta, el último handler es el controlador; los anteriores son guardas.
    const guardasDeLaRuta = capa.route.stack.slice(0, -1).map((c: any) => c.handle);
    for (const metodo of Object.keys(capa.route.methods)) {
      resultado.push({
        prefijo,
        metodo: metodo.toUpperCase(),
        ruta: capa.route.path,
        guardas: [...guardasDelRouter, ...guardasDeLaRuta],
      });
    }
  }
  return resultado;
}

beforeAll(async () => {
  // Valores de prueba: ninguna de estas rutas llega a la base de datos.
  process.env.DATABASE_URL ??= 'postgresql://prueba:prueba@localhost:5432/prueba';
  process.env.JWT_SECRET ??= 'secreto-de-prueba';
  process.env.DELETE_AUTH_PASSWORD ??= 'clave-de-prueba';
  secreto = process.env.JWT_SECRET;

  const { router } = await import('./routes/index.js');
  rutas = [];
  for (const capa of (router as any).stack) {
    if (!capa.handle?.stack) continue;
    // Prefijo del montaje, p. ej. /^\/articulos\/?(?=\/|$)/i → "articulos".
    const prefijo = /^\^\\\/(.+?)\\\/\?/.exec(capa.regexp.source)?.[1] ?? '';
    expect(prefijo, 'no se pudo leer el prefijo de un router').not.toBe('');
    if (SIN_GUARDA_DE_ROL.has(prefijo)) continue;
    rutas.push(...recorrerRouter(prefijo, capa.handle));
  }
});

// Ejecuta las guardas de la ruta con la identidad dada y dice si la petición
// habría llegado al controlador (true) o la guarda la rechazó (false).
function laPeticionPasa(ruta: RutaProbada, rol: Rol | null): boolean {
  const authorization =
    rol === null ? undefined : `Bearer ${jwt.sign({ sub: 'u1', role: rol, email: 'x@x.co' }, secreto)}`;
  const req = { headers: { authorization } } as unknown as Request;
  const res = {
    status() {
      return res;
    },
    json() {
      return res;
    },
  } as unknown as Response;

  for (const guarda of ruta.guardas) {
    let siguio = false;
    guarda(req, res, () => {
      siguio = true;
    });
    if (!siguio) return false;
  }
  return true;
}

const etiqueta = (r: RutaProbada) => `${r.metodo} /${r.prefijo}${r.ruta === '/' ? '' : r.ruta}`;
const rutasDe = (...prefijos: string[]) => rutas.filter((r) => prefijos.includes(r.prefijo));
const esLectura = (r: RutaProbada) => r.metodo === 'GET';

describe('ficha 08 · cobertura de la prueba', () => {
  it('encuentra las rutas de todos los módulos con guarda de rol', () => {
    expect(rutas.length).toBeGreaterThan(100);
    const prefijos = new Set(rutas.map((r) => r.prefijo));
    for (const esperado of [
      'articulos', 'opciones-menu', 'clientes', 'proveedores', 'compras', 'tax-rates', 'eventos',
      'inventario', 'dashboard', 'gastos-administrativos', 'juego-inventarios', 'estado-resultados',
      'nomina', 'negocios', 'agenda', 'cartera', 'usuarios', 'cotizaciones', 'auditoria', 'notificaciones',
      'impuestos',
    ]) {
      expect(prefijos.has(esperado), `falta el módulo ${esperado}`).toBe(true);
    }
  });
});

describe('ficha 08 · sin sesión nada pasa', () => {
  it('toda ruta rechaza una petición sin token', () => {
    const abiertas = rutas.filter((r) => laPeticionPasa(r, null)).map(etiqueta);
    expect(abiertas).toEqual([]);
  });
});

describe('ficha 08 · el Administrador accede a todo', () => {
  // Excepción de diseño: marcar entrada y salida es solo de Cocina/Nómina,
  // porque cada empleado marca su propio turno.
  const MARCAR_TURNO = ['POST /nomina/turnos/marcar-entrada', 'PUT /nomina/turnos/marcar-salida'];

  it('ninguna ruta le cierra el paso al Administrador, salvo marcar turno', () => {
    const cerradas = rutas.filter((r) => !laPeticionPasa(r, 'ADMINISTRADOR')).map(etiqueta);
    expect(cerradas.sort()).toEqual(MARCAR_TURNO);
  });

  it('marcar entrada y salida es exclusivo del empleado de Cocina/Nómina', () => {
    for (const r of rutasDe('nomina').filter((x) => MARCAR_TURNO.includes(etiqueta(x)))) {
      expect(laPeticionPasa(r, 'COCINA_NOMINA'), etiqueta(r)).toBe(true);
      for (const rol of ['ADMINISTRADOR', 'OPERACION', 'VENTAS', 'CONSULTA'] as const) {
        expect(laPeticionPasa(r, rol), `${etiqueta(r)} ${rol}`).toBe(false);
      }
    }
  });
});

describe('ficha 08 · usuario Consulta (solo lectura)', () => {
  it('un POST/PUT/PATCH/DELETE de Consulta a cualquier ruta de escritura devuelve 403', () => {
    const abiertas = rutas.filter((r) => !esLectura(r) && laPeticionPasa(r, 'CONSULTA')).map(etiqueta);
    expect(abiertas).toEqual([]);
  });

  it('no ve CRM, Agenda, Opciones de Menú, Cotizaciones, Usuarios, Auditoría ni Notificaciones, ni en lectura', () => {
    const abiertas = rutasDe('negocios', 'agenda', 'opciones-menu', 'cotizaciones', 'usuarios', 'auditoria', 'notificaciones')
      .filter((r) => laPeticionPasa(r, 'CONSULTA'))
      .map(etiqueta);
    expect(abiertas).toEqual([]);
  });

  it('sí puede leer los módulos operativos y financieros', () => {
    const lecturas = rutasDe(
      'dashboard', 'estado-resultados', 'juego-inventarios', 'inventario', 'compras', 'eventos',
      'articulos', 'clientes', 'proveedores', 'cartera', 'gastos-administrativos',
    ).filter((r) => r.metodo === 'GET' && r.ruta === '/');
    expect(lecturas.length).toBeGreaterThan(5);
    const cerradas = lecturas.filter((r) => !laPeticionPasa(r, 'CONSULTA')).map(etiqueta);
    expect(cerradas).toEqual([]);
  });
});

describe('ficha 08 · usuario Cocina/Nómina', () => {
  it('solo entra a rutas de nómina', () => {
    const fuera = rutas
      .filter((r) => r.prefijo !== 'nomina' && laPeticionPasa(r, 'COCINA_NOMINA'))
      .map(etiqueta);
    expect(fuera).toEqual([]);
  });

  it('dentro de nómina solo marca entrada/salida y ve sus turnos y su liquidación', () => {
    const permitidas = rutasDe('nomina').filter((r) => laPeticionPasa(r, 'COCINA_NOMINA')).map(etiqueta);
    expect(permitidas.length).toBeGreaterThanOrEqual(2);
    // Nada de administrar parámetros, festivos, empleados, ni crear/borrar turnos o incapacidades.
    for (const prohibida of [
      'PUT /nomina/parametros', 'POST /nomina/festivos', 'GET /nomina/empleados',
      'POST /nomina/turnos', 'POST /nomina/incapacidades',
    ]) {
      expect(permitidas, prohibida).not.toContain(prohibida);
    }
    expect(permitidas).toContain('POST /nomina/turnos/marcar-entrada');
    expect(permitidas).toContain('PUT /nomina/turnos/marcar-salida');
  });
});

describe('ficha 07 · corregir un anticipo antiguo', () => {
  it('es solo del Administrador', () => {
    const ruta = rutasDe('cartera').find((r) => r.ruta === '/cxc/:eventoId/anticipo')!;
    expect(laPeticionPasa(ruta, 'ADMINISTRADOR')).toBe(true);
    for (const rol of ['OPERACION', 'VENTAS', 'CONSULTA', 'COCINA_NOMINA'] as const) {
      expect(laPeticionPasa(ruta, rol), rol).toBe(false);
    }
  });
});

describe('ficha 09 · Impuestos', () => {
  it('solo Administrador y Consulta lo ven, y solo el Administrador escribe', () => {
    for (const r of rutasDe('impuestos')) {
      expect(laPeticionPasa(r, 'ADMINISTRADOR'), etiqueta(r)).toBe(true);
      expect(laPeticionPasa(r, 'CONSULTA'), etiqueta(r)).toBe(esLectura(r));
      for (const rol of ['OPERACION', 'VENTAS', 'COCINA_NOMINA'] as const) {
        expect(laPeticionPasa(r, rol), etiqueta(r) + " " + rol).toBe(false);
      }
    }
  });
});

describe('ficha 08 / 07 · acciones solo del Administrador', () => {
  const soloAdmin = (r: RutaProbada) =>
    laPeticionPasa(r, 'ADMINISTRADOR') &&
    !laPeticionPasa(r, 'OPERACION') &&
    !laPeticionPasa(r, 'VENTAS') &&
    !laPeticionPasa(r, 'CONSULTA') &&
    !laPeticionPasa(r, 'COCINA_NOMINA');

  it('Usuarios y Auditoría son exclusivos del Administrador', () => {
    const noExclusivas = rutasDe('usuarios', 'auditoria').filter((r) => !soloAdmin(r)).map(etiqueta);
    expect(noExclusivas).toEqual([]);
  });

  it('editar un abono y eliminar una compra son solo del Administrador', () => {
    const editarAbono = rutasDe('cartera').find((r) => r.metodo === 'PUT' && r.ruta === '/abonos/:abonoId');
    const eliminarCompra = rutasDe('compras').find((r) => r.metodo === 'DELETE' && r.ruta === '/:id');
    expect(editarAbono, 'no existe PUT /cartera/abonos/:abonoId').toBeDefined();
    expect(eliminarCompra, 'no existe DELETE /compras/:id').toBeDefined();
    expect(soloAdmin(editarAbono!)).toBe(true);
    expect(soloAdmin(eliminarCompra!)).toBe(true);
  });
});

describe('ficha 08 · Operación y Ventas tienen el mismo alcance de edición', () => {
  it('no hay ninguna ruta que una de las dos pueda usar y la otra no', () => {
    const distintas = rutas
      .filter((r) => laPeticionPasa(r, 'OPERACION') !== laPeticionPasa(r, 'VENTAS'))
      .map(etiqueta);
    expect(distintas).toEqual([]);
  });
});
