-- Propuesta 008: tipo de pago de cliente y anulación (nada se borra).
CREATE TYPE "TipoPago" AS ENUM ('ANTICIPO', 'ABONO', 'PAGO_TOTAL');

ALTER TABLE "abonos"
  ADD COLUMN "tipoPago" "TipoPago" NOT NULL DEFAULT 'ABONO',
  ADD COLUMN "anuladoAt" TIMESTAMP(3),
  ADD COLUMN "motivoAnulacion" TEXT,
  ADD COLUMN "anuladoById" TEXT;

ALTER TABLE "abonos" ADD CONSTRAINT "abonos_anuladoById_fkey" FOREIGN KEY ("anuladoById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
