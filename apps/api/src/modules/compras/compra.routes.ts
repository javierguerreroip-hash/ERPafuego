import { Router } from 'express';
import { FULL_ACCESS_ROLES, READ_ACCESS_ROLES } from '@erp-afuego/shared';
import { requireAuth, requireRole } from '../../middleware/auth.middleware.js';
import {
  agregarABandejaHandler,
  agregarLineasHandler,
  archivoFacturaHandler,
  borradorDeBandejaHandler,
  convertirLineaHandler,
  createHandler,
  deleteHandler,
  descartarBandejaHandler,
  estadoFacturaHandler,
  leerFacturaHandler,
  listarBandejaHandler,
  listHandler,
} from './compra.controller.js';

export const compraRouter = Router();

compraRouter.use(requireAuth);

compraRouter.get('/', requireRole(...READ_ACCESS_ROLES), listHandler);
// Bandeja de facturas pendientes (propuesta 005, etapa 3).
compraRouter.get('/bandeja', requireRole(...FULL_ACCESS_ROLES), listarBandejaHandler);
compraRouter.post('/bandeja', requireRole(...FULL_ACCESS_ROLES), agregarABandejaHandler);
compraRouter.get('/bandeja/:id/borrador', requireRole(...FULL_ACCESS_ROLES), borradorDeBandejaHandler);
compraRouter.delete('/bandeja/:id', requireRole(...FULL_ACCESS_ROLES), descartarBandejaHandler);
compraRouter.get('/factura-estado', requireRole(...READ_ACCESS_ROLES), estadoFacturaHandler);
compraRouter.get('/factura-archivo', requireRole(...READ_ACCESS_ROLES), archivoFacturaHandler);
compraRouter.post('/', requireRole(...FULL_ACCESS_ROLES), createHandler);
compraRouter.post('/agregar-lineas', requireRole(...FULL_ACCESS_ROLES), agregarLineasHandler);
compraRouter.post('/factura/leer', requireRole(...FULL_ACCESS_ROLES), leerFacturaHandler);
compraRouter.post('/factura/convertir', requireRole(...FULL_ACCESS_ROLES), convertirLineaHandler);
// Borrar una compra (post-lanzamiento, 2026-09-22) es más sensible que
// crearla — pedido por el negocio para poder corregir compras de
// prueba, pero solo el Administrador puede hacerlo (a diferencia del
// resto del módulo, que también está abierto a Operación/Ventas).
compraRouter.delete('/:id', requireRole('ADMINISTRADOR'), deleteHandler);
