-- Propuesta 004 (2026-12-06): una cotización puede traer de 1 a 5 opciones.
-- La Opción 1 sigue en las columnas de siempre; las opciones 2 a 5 se guardan
-- en "alternativas" (JSON). Las cotizaciones existentes quedan como cotizaciones
-- de una sola opción (alternativas = [] y opción principal = 1).
ALTER TABLE "cotizaciones" ADD COLUMN "nombreOpcion1" TEXT NOT NULL DEFAULT '';
ALTER TABLE "cotizaciones" ADD COLUMN "alternativas" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "cotizaciones" ADD COLUMN "opcionPrincipal" INTEGER NOT NULL DEFAULT 1;
