-- Propuesta 004 · etapa 3 (2026-12-10): al marcar "Ganado" una cotización con
-- varias opciones, se guarda cuál aceptó el cliente (1 a 5). NULL = aún no se
-- ha elegido (o la cotización tiene una sola opción).
ALTER TABLE "cotizaciones" ADD COLUMN "opcionElegida" INTEGER;
