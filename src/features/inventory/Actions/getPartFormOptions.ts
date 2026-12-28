'use server'

import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { mayDo } from '../Lib/partCatalog.server'

/**
 * What the part form and the markup catalogue offer to choose from. Reading
 * the names takes only access to the inventory: seeing or changing the lists
 * themselves is a permission of its own.
 */
export async function getPartFormOptions() {
  return withAuth(
    async (ctx) => {
      const { organizationId } = ctx
      const named = { where: { organizationId }, select: { name: true } } as const
      const [suppliers, locations, categories, markups, canAddSupplier, canAddLocation] =
        await Promise.all([
          db.supplier.findMany({ ...named, orderBy: { name: 'asc' } }),
          db.stockLocation.findMany({ ...named, orderBy: { name: 'asc' } }),
          db.inventoryPart.findMany({
            where: { organizationId, isArchived: false, category: { not: null } },
            select: { category: true },
            distinct: ['category'],
            orderBy: { category: 'asc' },
          }),
          db.partMarkup.findMany({
            where: { organizationId },
            select: { supplier: true, category: true, percent: true },
            orderBy: [{ supplier: 'asc' }, { category: 'asc' }],
          }),
          mayDo(ctx, PermissionAction.CREATE, PermissionSubject.SUPPLIERS),
          mayDo(ctx, PermissionAction.CREATE, PermissionSubject.STOCK_LOCATIONS),
        ])
      return {
        suppliers: suppliers.map(({ name }) => name),
        locations: locations.map(({ name }) => name),
        categories: categories.flatMap(({ category }) => category || []),
        markups,
        canAddSupplier,
        canAddLocation,
      }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.INVENTORY },
      ],
    }
  )
}
