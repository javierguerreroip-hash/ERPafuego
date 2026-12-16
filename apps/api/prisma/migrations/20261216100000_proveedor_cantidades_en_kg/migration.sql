-- Proveedores cuya factura trae la cantidad en kg aunque la unidad diga "unidad".
ALTER TABLE "proveedores" ADD COLUMN "cantidadesEnKg" BOOLEAN NOT NULL DEFAULT false;

-- Proveedor habitual de frutas y verduras (factura "UNO" con cantidades en kg):
-- se marca por su NIT (sin dígito de verificación ni puntuación). Si todavía no
-- existe en Proveedores, no cambia nada y se marca a mano desde Proveedores → Editar.
UPDATE "proveedores"
SET "cantidadesEnKg" = true
WHERE regexp_replace("identificacion", '[^0-9]', '', 'g') LIKE '1040738640%';
