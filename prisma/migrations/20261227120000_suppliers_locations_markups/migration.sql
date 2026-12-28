-- AlterTable
ALTER TABLE "service_records" ADD COLUMN     "buyerTaxId" TEXT;

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_locations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "stock_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "part_markups" (
    "id" TEXT NOT NULL,
    "supplier" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "percent" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "part_markups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_organizationId_name_key" ON "suppliers"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "stock_locations_organizationId_name_key" ON "stock_locations"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "part_markups_organizationId_supplier_category_key" ON "part_markups"("organizationId", "supplier", "category");

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_locations" ADD CONSTRAINT "stock_locations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_markups" ADD CONSTRAINT "part_markups_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The suppliers and locations typed on parts so far become the first entries
-- of their lists. One spelling per name: "bosch " and "Bosch" are one supplier.
INSERT INTO "suppliers" ("id", "name", "phone", "email", "updatedAt", "organizationId")
SELECT DISTINCT ON ("organizationId", lower(btrim("supplier")))
    gen_random_uuid()::text,
    btrim("supplier"),
    NULLIF(btrim("supplierPhone"), ''),
    NULLIF(btrim("supplierEmail"), ''),
    CURRENT_TIMESTAMP,
    "organizationId"
FROM "inventory_parts"
WHERE "organizationId" IS NOT NULL AND btrim("supplier") <> ''
ORDER BY
    "organizationId",
    lower(btrim("supplier")),
    (NULLIF(btrim("supplierPhone"), '') IS NOT NULL OR NULLIF(btrim("supplierEmail"), '') IS NOT NULL) DESC,
    "updatedAt" DESC;

INSERT INTO "stock_locations" ("id", "name", "updatedAt", "organizationId")
SELECT DISTINCT ON ("organizationId", lower(btrim("location")))
    gen_random_uuid()::text,
    btrim("location"),
    CURRENT_TIMESTAMP,
    "organizationId"
FROM "inventory_parts"
WHERE "organizationId" IS NOT NULL AND btrim("location") <> ''
ORDER BY "organizationId", lower(btrim("location")), "updatedAt" DESC;

-- Parts then carry the name exactly as it is in the list.
UPDATE "inventory_parts" p
SET "supplier" = s."name"
FROM "suppliers" s
WHERE s."organizationId" = p."organizationId"
  AND lower(btrim(p."supplier")) = lower(s."name")
  AND p."supplier" <> s."name";

UPDATE "inventory_parts" p
SET "location" = l."name"
FROM "stock_locations" l
WHERE l."organizationId" = p."organizationId"
  AND lower(btrim(p."location")) = lower(l."name")
  AND p."location" <> l."name";

-- The one markup a workshop had applied to its whole inventory is now the
-- rule for every supplier and every category.
INSERT INTO "part_markups" ("id", "supplier", "category", "percent", "updatedAt", "organizationId")
SELECT gen_random_uuid()::text, '', '', round(("value"::numeric - 1) * 100, 2), CURRENT_TIMESTAMP, "organizationId"
FROM "app_settings"
WHERE "key" = 'inventory.markupMultiplier'
  AND "organizationId" IS NOT NULL
  AND "value" ~ '^[0-9]{1,6}(\.[0-9]+)?$'
  AND "value"::numeric > 0
ON CONFLICT DO NOTHING;

-- Sign-up is closed unless a super admin opens it. Until now "false" was
-- stored by any save of the platform settings, so it says nothing about
-- somebody having wanted sign-up open.
DELETE FROM "system_settings" WHERE "key" = 'registration.disabled' AND "value" = 'false';
