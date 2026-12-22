import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { pagoImpuestoSchema, parametrosImpuestosSchema } from '@erp-afuego/shared';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import * as service from './impuestos.service.js';

const anioSchema = z.coerce.number().int().min(2024).max(2100);
const bimestreSchema = z.coerce.number().int().min(1).max(6);

function manejar(accion: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await accion(req, res);
    } catch (error) {
      next(error);
    }
  };
}

export const impuestosRouter = Router();

impuestosRouter.use(requireAuth);

// Ver: Administrador y Consulta. Escribir: solo Administrador (ficha 09).
impuestosRouter.get(
  '/:anio',
  requireRole('ADMINISTRADOR', 'CONSULTA'),
  manejar(async (req, res) => {
    res.json(await service.getReporte(anioSchema.parse(req.params.anio)));
  }),
);
impuestosRouter.put(
  '/:anio/parametros',
  requireRole('ADMINISTRADOR'),
  manejar(async (req, res) => {
    await service.guardarParametros(anioSchema.parse(req.params.anio), parametrosImpuestosSchema.parse(req.body));
    res.status(204).send();
  }),
);
impuestosRouter.put(
  '/:anio/pagos/:bimestre',
  requireRole('ADMINISTRADOR'),
  manejar(async (req, res) => {
    await service.marcarPago(
      anioSchema.parse(req.params.anio),
      bimestreSchema.parse(req.params.bimestre),
      pagoImpuestoSchema.parse(req.body),
      req.user!.sub,
    );
    res.status(204).send();
  }),
);
impuestosRouter.delete(
  '/:anio/pagos/:bimestre',
  requireRole('ADMINISTRADOR'),
  manejar(async (req, res) => {
    await service.quitarPago(anioSchema.parse(req.params.anio), bimestreSchema.parse(req.params.bimestre));
    res.status(204).send();
  }),
);
