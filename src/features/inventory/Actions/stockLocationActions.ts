'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { revalidateInventory } from '../Lib/revalidateInventory'
import { stockLocationSchema } from '../Schema/partCatalogSchema'

const SUBJECT = PermissionSubject.STOCK_LOCATIONS

/** Why the change is refused, in the reader's language. */
async function refusal(reason: 'duplicateName' | 'notFound' | 'inUse') {
  return new Error((await getTranslations('inventory.stockLocations.errors'))(reason))
}

function revalidate() {
  revalidatePath('/stock-locations')
  revalidateInventory()
}

/** Every stock location of the workshop, with how many parts are kept in each. */
export async function getStockLocations() {
  return withAuth(
    async ({ organizationId }) => {
      const [locations, counts] = await Promise.all([
        db.stockLocation.findMany({
          where: { organizationId },
          select: { id: true, name: true, description: true },
          orderBy: { name: 'asc' },
        }),
        db.inventoryPart.groupBy({
          by: ['location'],
          where: { organizationId, isArchived: false, location: { not: null } },
          _count: { _all: true },
        }),
      ])
      const used = new Map(counts.map((row) => [row.location, row._count._all]))
      return locations.map((location) => ({ ...location, parts: used.get(location.name) ?? 0 }))
    },
    { requiredPermissions: [{ action: PermissionAction.READ, subject: SUBJECT }] }
  )
}

export async function createStockLocation(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const { name, description } = stockLocationSchema.parse(input)
      const taken = await db.stockLocation.findFirst({
        where: { organizationId, name: { equals: name, mode: 'insensitive' } },
        select: { id: true },
      })
      if (taken) throw await refusal('duplicateName')
      const location = await db.stockLocation.create({
        data: { name, description: description || null, organizationId },
        select: { id: true, name: true },
      })
      revalidate()
      return location
    },
    {
      requiredPermissions: [{ action: PermissionAction.CREATE, subject: SUBJECT }],
      audit: ({ result }) => ({
        action: 'stockLocation.create',
        entity: 'StockLocation',
        entityId: result.id,
        details: { key: 'stockLocation_create', params: { name: result.name } },
      }),
    }
  )
}

/** Saves a location, and carries a new name to the parts kept there. */
export async function updateStockLocation(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const { id, name, description } = stockLocationSchema.parse(input)
      if (!id) throw await refusal('notFound')
      const saved = await db.$transaction(async (tx) => {
        const before = await tx.stockLocation.findFirst({
          where: { id, organizationId },
          select: { name: true },
        })
        if (!before) throw await refusal('notFound')
        const taken = await tx.stockLocation.findFirst({
          where: { organizationId, id: { not: id }, name: { equals: name, mode: 'insensitive' } },
          select: { id: true },
        })
        if (taken) throw await refusal('duplicateName')
        await tx.stockLocation.updateMany({
          where: { id, organizationId },
          data: { name, description: description || null },
        })
        if (before.name !== name) {
          await tx.inventoryPart.updateMany({
            where: { organizationId, location: before.name },
            data: { location: name },
          })
        }
        return { id, name }
      })
      revalidate()
      return saved
    },
    {
      requiredPermissions: [{ action: PermissionAction.UPDATE, subject: SUBJECT }],
      audit: ({ result }) => ({
        action: 'stockLocation.update',
        entity: 'StockLocation',
        entityId: result.id,
        details: { key: 'stockLocation_update', params: { name: result.name } },
      }),
    }
  )
}

/** Deletes a location no part is kept in, archived parts included. */
export async function deleteStockLocation(id: string) {
  return withAuth(
    async ({ organizationId }) => {
      const deleted = await db.$transaction(async (tx) => {
        const location = await tx.stockLocation.findFirst({
          where: { id, organizationId },
          select: { id: true, name: true },
        })
        if (!location) throw await refusal('notFound')
        const parts = await tx.inventoryPart.count({
          where: { organizationId, location: location.name },
        })
        if (parts > 0) throw await refusal('inUse')
        await tx.stockLocation.deleteMany({ where: { id, organizationId } })
        return location
      })
      revalidate()
      return deleted
    },
    {
      requiredPermissions: [{ action: PermissionAction.DELETE, subject: SUBJECT }],
      audit: ({ result }) => ({
        action: 'stockLocation.delete',
        entity: 'StockLocation',
        entityId: result.id,
        details: { key: 'stockLocation_delete', params: { name: result.name } },
      }),
    }
  )
}
