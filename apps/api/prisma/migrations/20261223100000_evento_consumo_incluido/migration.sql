-- Venta facturada con el impuesto al consumo incluido en el precio (ficha 03).
ALTER TABLE "eventos" ADD COLUMN "consumoIncluido" BOOLEAN NOT NULL DEFAULT false;
