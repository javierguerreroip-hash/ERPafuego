import type { NextFunction, Request, Response } from 'express';
import { cotizacionModificarSchema, cotizacionSchema } from '@erp-afuego/shared';
import * as cotizacionService from './cotizacion.service.js';

// Propuesta 003: modificar una cotización ya vendida (crea una versión nueva).
export async function modificarHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const entrada = cotizacionModificarSchema.parse(req.body);
    const usuario = { id: req.user!.sub, role: req.user!.role };
    res.json(await cotizacionService.modificarCotizacionVendida(req.params.id, entrada, usuario));
  } catch (error) {
    next(error);
  }
}

export async function versionesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await cotizacionService.listVersiones(req.params.id));
  } catch (error) {
    next(error);
  }
}

export async function listHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await cotizacionService.listCotizaciones());
  } catch (error) {
    next(error);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await cotizacionService.getCotizacion(req.params.id));
  } catch (error) {
    next(error);
  }
}

export async function createHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = cotizacionSchema.parse(req.body);
    const registeredById = req.user!.sub;
    res.status(201).json(await cotizacionService.createCotizacion(input, registeredById));
  } catch (error) {
    next(error);
  }
}

export async function updateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = cotizacionSchema.parse(req.body);
    res.json(await cotizacionService.updateCotizacion(req.params.id, input));
  } catch (error) {
    next(error);
  }
}
