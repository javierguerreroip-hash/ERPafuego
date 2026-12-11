import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { facturaLeerSchema } from '@erp-afuego/shared';
import { env } from '../../config/env.js';
import * as bandejaService from '../compras/bandeja.service.js';

// Propuesta 005 (etapa 4): entrada para el Apps Script del dueño. NO usa el
// inicio de sesión de las personas: se autentica con una clave secreta
// compartida (variable BANDEJA_API_KEY en Netlify y propiedad privada del
// script). Esta clave solo permite una cosa: dejar facturas en la bandeja.
// No puede leer ni registrar compras ni tocar ningún otro dato.

function requireClaveScript(req: Request, res: Response, next: NextFunction) {
  const esperada = env.BANDEJA_API_KEY;
  if (!esperada) {
    res.status(503).json({ message: 'La conexión con el script no está configurada en el ERP.' });
    return;
  }
  const recibida = req.header('x-api-key') ?? '';
  const a = Buffer.from(recibida);
  const b = Buffer.from(esperada);
  // Comparación en tiempo constante para no filtrar la clave por tiempos de respuesta.
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    res.status(401).json({ message: 'Clave inválida' });
    return;
  }
  next();
}

export const integracionRouter = Router();

integracionRouter.post(
  '/bandeja-facturas',
  requireClaveScript,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = facturaLeerSchema.parse(req.body);
      res.status(201).json(await bandejaService.agregarABandeja(input, 'SCRIPT'));
    } catch (error) {
      next(error);
    }
  },
);
