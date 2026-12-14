-- Propuesta 003 (2026-12-14): modificar una cotización ya vendida, con versiones.

-- AlterTable: número de la versión vigente (1 = la original).
ALTER TABLE "cotizaciones" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "cotizacion_versiones" (
    "id" TEXT NOT NULL,
    "cotizacionId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "reconstruida" BOOLEAN NOT NULL DEFAULT false,
    "snapshot" JSONB NOT NULL,
    "totalAntes" DECIMAL(14,2),
    "totalDespues" DECIMAL(14,2) NOT NULL,
    "cambios" JSONB NOT NULL DEFAULT '[]',
    "creadaPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cotizacion_versiones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cotizacion_versiones_cotizacionId_numero_key" ON "cotizacion_versiones"("cotizacionId", "numero");

-- AddForeignKey
ALTER TABLE "cotizacion_versiones" ADD CONSTRAINT "cotizacion_versiones_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "cotizaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cotizacion_versiones" ADD CONSTRAINT "cotizacion_versiones_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
