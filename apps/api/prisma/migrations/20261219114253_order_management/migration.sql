/*
  Warnings:

  - A unique constraint covering the columns `[orderId,productId]` on the table `InventoryReservation` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[orderId,productId]` on the table `OrderItem` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `requestHash` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "requestHash" VARCHAR(64) NOT NULL,
ALTER COLUMN "totalAmount" SET DATA TYPE DECIMAL(18,2);

-- AlterTable
ALTER TABLE "OrderEvent" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "publishedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "InventoryReservation_status_expiresAt_idx" ON "InventoryReservation"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryReservation_orderId_productId_key" ON "InventoryReservation"("orderId", "productId");

-- CreateIndex
CREATE INDEX "OrderEvent_publishedAt_createdAt_idx" ON "OrderEvent"("publishedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_orderId_productId_key" ON "OrderItem"("orderId", "productId");

ALTER TABLE "Product"
ADD CONSTRAINT "product_stock_nonnegative"
CHECK ("stock" >= 0);

ALTER TABLE "Product"
ADD CONSTRAINT "product_price_positive"
CHECK ("price" > 0);

ALTER TABLE "OrderItem"
ADD CONSTRAINT "order_item_quantity_positive"
CHECK ("quantity" > 0);

ALTER TABLE "InventoryReservation"
ADD CONSTRAINT "reservation_quantity_positive"
CHECK ("quantity" > 0);

ALTER TABLE "Order"
ADD CONSTRAINT "order_total_nonnegative"
CHECK ("totalAmount" >= 0);