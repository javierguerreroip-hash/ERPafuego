-- Pantalla de Impuestos (ficha 09): parámetros por año y pagos por bimestre.
CREATE TABLE "impuesto_parametros" (
    "id" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "uvt" DECIMAL(12,2) NOT NULL,
    "icaPorMil" DECIMAL(6,3) NOT NULL,
    "tramos" JSONB NOT NULL,
    "fechas" JSONB NOT NULL,
    "nota" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "impuesto_parametros_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "impuesto_parametros_anio_key" ON "impuesto_parametros"("anio");

CREATE TABLE "impuesto_pagos" (
    "id" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "bimestre" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "valor" DECIMAL(14,2) NOT NULL,
    "registradoPor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "impuesto_pagos_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "impuesto_pagos_anio_bimestre_key" ON "impuesto_pagos"("anio", "bimestre");

INSERT INTO "impuesto_parametros" ("id", "anio", "uvt", "icaPorMil", "tramos", "fechas", "nota", "updatedAt") VALUES
('impuestos-2026', 2026, 52374, 11.5,
 '[{"hastaUvt":1000,"tarifa":0.031},{"hastaUvt":2500,"tarifa":0.034},{"hastaUvt":5000,"tarifa":0.04},{"hastaUvt":null,"tarifa":0.045}]',
 '["2026-05-15","2026-06-16","2026-07-15","2026-09-14","2026-11-17","2027-01-18"]',
 'Declaración anual de IVA 2026: 16 feb 2027. Declaración anual SIMPLE 2026: 16 abr 2027.',
 CURRENT_TIMESTAMP),
('impuestos-2027', 2027, 55673, 11.5,
 '[{"hastaUvt":1000,"tarifa":0.034},{"hastaUvt":2500,"tarifa":0.038},{"hastaUvt":5000,"tarifa":0.055},{"hastaUvt":16666,"tarifa":0.063},{"hastaUvt":null,"tarifa":0.085}]',
 '["2027-05-17","2027-06-15","2027-07-16","2027-09-14","2027-11-16","2028-01-17"]',
 'Tarifas de la reforma aprobada el 21 dic 2026, pendiente de sanción. UVT 2027 todavía es propuesta de la DIAN. Confirmar con contabilidad.',
 CURRENT_TIMESTAMP);
