-- El recargo de lista se guarda con 5 decimales para que el precio de lista sea efectivo ÷ (1 − descuento)
-- (15 % de descuento = 17,64706 % de recargo). Solo amplía la columna: no cambia ningún valor.
ALTER TABLE "Settings" ALTER COLUMN "listSurchargePercent" SET DATA TYPE DECIMAL(8,5);
