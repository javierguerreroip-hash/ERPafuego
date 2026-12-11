import type { NextFunction, Request, Response } from 'express';
import {
  compraAgregarLineasSchema,
  compraBatchSchema,
  facturaConvertirSchema,
  facturaLeerSchema,
} from '@erp-afuego/shared';
import { assertDeleteAuthorized } from '../../middleware/delete-auth.js';
import * as compraService from './compra.service.js';
import * as bandejaService from './bandeja.service.js';
import * as facturaService from './factura.service.js';

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const articuloId = typeof req.query.articuloId === 'string' ? req.query.articuloId : undefined;
    const proveedorId =
      typeof req.query.proveedorId === 'string' ? req.query.proveedorId : undefined;
    // start/end son opcionales (a diferencia de los reportes de período
    // como Inventario/Dashboard) — sin ellos se listan todas las compras,
    // igual que antes de este filtro.
    const startParam = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endParam = typeof req.query.end === 'string' ? req.query.end : undefined;
    const startDate = startParam ? new Date(`${startParam}T00:00:00.000Z`) : undefined;
    const endDate = endParam ? new Date(`${endParam}T23:59:59.999Z`) : undefined;
    res.json(await compraService.listCompras({ articuloId, proveedorId, startDate, endDate }));
  } catch (error) {
    next(error);
  }
}

export async function createHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = compraBatchSchema.parse(req.body);
    const registeredById = req.user!.sub;
    res.status(201).json(await compraService.createCompraBatch(input, registeredById));
  } catch (error) {
    next(error);
  }
}

// Propuesta 005 (etapa 3): bandeja de facturas pendientes.
export async function listarBandejaHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await bandejaService.listarBandeja());
  } catch (error) {
    next(error);
  }
}

export async function agregarABandejaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = facturaLeerSchema.parse(req.body);
    res.status(201).json(await bandejaService.agregarABandeja(input, 'MANUAL'));
  } catch (error) {
    next(error);
  }
}

export async function borradorDeBandejaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await bandejaService.borradorDeBandeja(req.params.id));
  } catch (error) {
    next(error);
  }
}

export async function descartarBandejaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await bandejaService.descartar(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

// Propuesta 006: estado de pago de una factura (para avisar antes de agregarle líneas).
export async function estadoFacturaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const proveedorId = typeof req.query.proveedorId === 'string' ? req.query.proveedorId : '';
    const facturaNumero = typeof req.query.facturaNumero === 'string' ? req.query.facturaNumero : '';
    if (!proveedorId || !facturaNumero) {
      res.status(400).json({ message: 'Faltan el proveedor y el número de factura' });
      return;
    }
    res.json(await compraService.getEstadoFactura(proveedorId, facturaNumero));
  } catch (error) {
    next(error);
  }
}

// Propuesta 006: agregar líneas a una factura ya registrada.
export async function agregarLineasHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = compraAgregarLineasSchema.parse(req.body);
    res.status(201).json(await compraService.agregarLineasAFactura(input, req.user!.sub));
  } catch (error) {
    next(error);
  }
}

export async function deleteHandler(req: Request, res: Response, next: NextFunction) {
  try {
    assertDeleteAuthorized(req);
    await compraService.deleteCompra(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

// Propuesta 005: leer la factura electrónica y devolver un borrador (no guarda).
export async function leerFacturaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = facturaLeerSchema.parse(req.body);
    res.json(await facturaService.leerFacturaElectronica(input));
  } catch (error) {
    next(error);
  }
}

export async function convertirLineaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = facturaConvertirSchema.parse(req.body);
    res.json(await facturaService.convertirLineaDeFactura(input));
  } catch (error) {
    next(error);
  }
}

// Propuesta 005 (etapa 2): archivo de respaldo de una factura (zip/xml en base64).
export async function archivoFacturaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const proveedorId = typeof req.query.proveedorId === 'string' ? req.query.proveedorId : '';
    const facturaNumero = typeof req.query.facturaNumero === 'string' ? req.query.facturaNumero : '';
    if (!proveedorId || !facturaNumero) {
      res.status(400).json({ message: 'Faltan el proveedor y el número de factura' });
      return;
    }
    res.json(await compraService.getFacturaArchivo(proveedorId, facturaNumero));
  } catch (error) {
    next(error);
  }
}
