-- Propuesta 005 · etapa 3 (2026-12-11): bandeja de facturas pendientes.

-- CreateTable
CREATE TABLE "facturas_pendientes" (
    "id" TEXT NOT NULL,
    "nombreArchivo" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "contenido" TEXT NOT NULL,
    "facturaNumero" TEXT NOT NULL,
    "claveFactura" TEXT NOT NULL,
    "proveedorNit" TEXT NOT NULL,
    "proveedorNombre" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "origen" TEXT NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facturas_pendientes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "facturas_pendientes_proveedorNit_claveFactura_key" ON "facturas_pendientes"("proveedorNit", "claveFactura");

-- CreateIndex
CREATE INDEX "facturas_pendientes_estado_idx" ON "facturas_pendientes"("estado");
