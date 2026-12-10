-- Propuesta 005 · etapa 2 (2026-12-11): memoria de la lectura de facturas
-- (artículo y equivalencia de unidades por proveedor) y respaldo del archivo
-- de cada factura (zip/xml en base64).

-- CreateTable
CREATE TABLE "factura_alias" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "codigoProveedor" TEXT NOT NULL DEFAULT '',
    "descripcion" TEXT NOT NULL,
    "articuloId" TEXT NOT NULL,
    "equivalencia" DECIMAL(14,6),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "factura_alias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "factura_archivos" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "facturaNumero" TEXT NOT NULL,
    "nombreArchivo" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "contenido" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "factura_archivos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "factura_alias_proveedorId_descripcion_key" ON "factura_alias"("proveedorId", "descripcion");

-- CreateIndex
CREATE INDEX "factura_alias_proveedorId_codigoProveedor_idx" ON "factura_alias"("proveedorId", "codigoProveedor");

-- CreateIndex
CREATE UNIQUE INDEX "factura_archivos_proveedorId_facturaNumero_key" ON "factura_archivos"("proveedorId", "facturaNumero");

-- AddForeignKey
ALTER TABLE "factura_alias" ADD CONSTRAINT "factura_alias_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "factura_alias" ADD CONSTRAINT "factura_alias_articuloId_fkey" FOREIGN KEY ("articuloId") REFERENCES "articulos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "factura_archivos" ADD CONSTRAINT "factura_archivos_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
