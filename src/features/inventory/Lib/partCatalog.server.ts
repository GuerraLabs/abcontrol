import 'server-only'
import { getTranslations } from 'next-intl/server'
import type { TxClient } from '@/lib/db'
import { getCachedMembership } from '@/lib/cached-session'
import { hasPermission, PermissionAction, PermissionSubject } from '@/lib/permissions'
import type { AuthContext } from '@/lib/with-auth'

/**
 * Suppliers and stock locations as parts use them: by name. A part may only
 * take a name that is in the workshop's list, and somebody who may add to the
 * list adds a new name to it by saving the part.
 */

type CatalogClient = Pick<TxClient, 'supplier' | 'stockLocation'>

/** Whether this person's role allows it, by the rules `withAuth` applies. */
export async function mayDo(
  ctx: AuthContext,
  action: PermissionAction,
  subject: PermissionSubject
): Promise<boolean> {
  if (ctx.isAdmin) return true
  const membership = await getCachedMembership(ctx.userId)
  return hasPermission(membership?.customRole?.permissions ?? [], { action, subject })
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * The supplier a part is saved with, spelled as the list has it, and the
 * contact details that go with it. `current` is what the part has now: a name
 * from before the list, or since taken off it, may stay on the part.
 */
export async function resolvePartSupplier(
  client: CatalogClient,
  ctx: AuthContext,
  typed: string,
  current?: string | null
): Promise<{ name: string; phone?: string | null; email?: string | null }> {
  const name = typed.trim()
  if (!name || (current && sameName(name, current))) return { name: name && (current ?? name) }
  const known = await client.supplier.findFirst({
    where: { organizationId: ctx.organizationId, name: { equals: name, mode: 'insensitive' } },
    select: { name: true, phone: true, email: true },
  })
  if (known) return known
  if (!(await mayDo(ctx, PermissionAction.CREATE, PermissionSubject.SUPPLIERS))) {
    throw new Error((await getTranslations('inventory.suppliers.errors'))('notListed'))
  }
  await client.supplier.createMany({
    data: [{ name, organizationId: ctx.organizationId }],
    skipDuplicates: true,
  })
  return { name, phone: null, email: null }
}

/** The location a part is saved with, under the same rules as its supplier. */
export async function resolvePartLocation(
  client: CatalogClient,
  ctx: AuthContext,
  typed: string,
  current?: string | null
): Promise<string> {
  const name = typed.trim()
  if (!name || (current && sameName(name, current))) return name && (current ?? name)
  const known = await client.stockLocation.findFirst({
    where: { organizationId: ctx.organizationId, name: { equals: name, mode: 'insensitive' } },
    select: { name: true },
  })
  if (known) return known.name
  if (!(await mayDo(ctx, PermissionAction.CREATE, PermissionSubject.STOCK_LOCATIONS))) {
    throw new Error((await getTranslations('inventory.stockLocations.errors'))('notListed'))
  }
  await client.stockLocation.createMany({
    data: [{ name, organizationId: ctx.organizationId }],
    skipDuplicates: true,
  })
  return name
}

/** Lists the suppliers and locations parts name that are in neither list yet. */
export async function catalogFromParts(
  client: Pick<TxClient, 'inventoryPart' | 'supplier' | 'stockLocation'>,
  organizationId: string
): Promise<void> {
  const [parts, suppliers, locations] = await Promise.all([
    client.inventoryPart.findMany({
      where: { organizationId },
      select: { supplier: true, location: true },
    }),
    client.supplier.findMany({ where: { organizationId }, select: { name: true } }),
    client.stockLocation.findMany({ where: { organizationId }, select: { name: true } }),
  ])
  const missing = (names: (string | null)[], listed: { name: string }[]) => {
    const seen = new Set(listed.map(({ name }) => name.trim().toLowerCase()))
    return names.flatMap((raw) => {
      const name = raw?.trim() ?? ''
      if (!name || seen.has(name.toLowerCase())) return []
      seen.add(name.toLowerCase())
      return [{ name, organizationId }]
    })
  }
  await client.supplier.createMany({
    data: missing(
      parts.map((part) => part.supplier),
      suppliers
    ),
    skipDuplicates: true,
  })
  await client.stockLocation.createMany({
    data: missing(
      parts.map((part) => part.location),
      locations
    ),
    skipDuplicates: true,
  })
}

/** What this person may do on one of the lists, so its page offers only that. */
export async function catalogRights(
  ctx: AuthContext,
  subject: PermissionSubject.SUPPLIERS | PermissionSubject.STOCK_LOCATIONS
): Promise<{ create: boolean; update: boolean; delete: boolean }> {
  const [create, update, remove] = await Promise.all([
    mayDo(ctx, PermissionAction.CREATE, subject),
    mayDo(ctx, PermissionAction.UPDATE, subject),
    mayDo(ctx, PermissionAction.DELETE, subject),
  ])
  return { create, update, delete: remove }
}
