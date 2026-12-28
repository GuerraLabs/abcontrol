'use server'

import { Prisma } from '@/generated/prisma/client'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { onInventoryChanged } from '../Lib/onInventoryChanged'
import { partMarkupsSchema } from '../Schema/partCatalogSchema'

/**
 * Saves the whole markup catalogue and, when asked, prices the parts in stock
 * by it. A part no rule covers keeps its price.
 */
export async function savePartMarkups(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const { rules, apply, overrideExisting } = partMarkupsSchema.parse(input)

      const updated = await db.$transaction(async (tx) => {
        await tx.partMarkup.deleteMany({ where: { organizationId } })
        await tx.partMarkup.createMany({ data: rules.map((rule) => ({ ...rule, organizationId })) })
        if (!apply) return 0

        // Raw SQL so @updatedAt stays put and the list keeps its order. The
        // most specific rule first, as in markupPercentForPart.
        return tx.$executeRaw`
          UPDATE "public"."inventory_parts" p
          SET "sellPrice" = ROUND((p."unitCost" * (1 + r."percent" / 100))::numeric, 2)
          FROM (
            SELECT DISTINCT ON (ip."id") ip."id", m."percent"
            FROM "public"."inventory_parts" ip
            JOIN "public"."part_markups" m
              ON m."organizationId" = ip."organizationId"
             AND (m."supplier" = '' OR lower(m."supplier") = lower(btrim(ip."supplier")))
             AND (m."category" = '' OR lower(m."category") = lower(btrim(ip."category")))
            WHERE ip."organizationId" = ${organizationId}
            ORDER BY ip."id", (m."supplier" <> '') DESC, (m."category" <> '') DESC
          ) r
          WHERE p."id" = r."id"
            AND p."organizationId" = ${organizationId}
            AND p."isArchived" = false
            ${overrideExisting ? Prisma.sql`` : Prisma.sql`AND p."sellPrice" = 0`}
        `
      })

      await onInventoryChanged(organizationId)
      return { updated, rules: rules.length, applied: apply }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.UPDATE, subject: PermissionSubject.INVENTORY },
      ],
      audit: ({ result }) => ({
        action: 'inventory.saveMarkups',
        entity: 'InventoryPart',
        details: {
          key: 'inventory_saveMarkups',
          params: { rules: result.rules, count: result.updated },
        },
      }),
    }
  )
}
