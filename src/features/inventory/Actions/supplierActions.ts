'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { revalidateInventory } from '../Lib/revalidateInventory'
import { supplierSchema } from '../Schema/partCatalogSchema'

const SUBJECT = PermissionSubject.SUPPLIERS

/** Why the change is refused, in the reader's language. */
async function refusal(reason: 'duplicateName' | 'notFound' | 'inUse') {
  return new Error((await getTranslations('inventory.suppliers.errors'))(reason))
}

function revalidate() {
  revalidatePath('/suppliers')
  revalidateInventory()
}

/** Every supplier of the workshop, with how many parts name each. */
export async function getSuppliers() {
  return withAuth(
    async ({ organizationId }) => {
      const [suppliers, counts] = await Promise.all([
        db.supplier.findMany({
          where: { organizationId },
          select: { id: true, name: true, phone: true, email: true, notes: true },
          orderBy: { name: 'asc' },
        }),
        db.inventoryPart.groupBy({
          by: ['supplier'],
          where: { organizationId, isArchived: false, supplier: { not: null } },
          _count: { _all: true },
        }),
      ])
      const used = new Map(counts.map((row) => [row.supplier, row._count._all]))
      return suppliers.map((supplier) => ({ ...supplier, parts: used.get(supplier.name) ?? 0 }))
    },
    { requiredPermissions: [{ action: PermissionAction.READ, subject: SUBJECT }] }
  )
}

export async function createSupplier(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const { name, phone, email, notes } = supplierSchema.parse(input)
      const taken = await db.supplier.findFirst({
        where: { organizationId, name: { equals: name, mode: 'insensitive' } },
        select: { id: true },
      })
      if (taken) throw await refusal('duplicateName')
      const supplier = await db.supplier.create({
        data: {
          name,
          phone: phone || null,
          email: email || null,
          notes: notes || null,
          organizationId,
        },
        select: { id: true, name: true },
      })
      revalidate()
      return supplier
    },
    {
      requiredPermissions: [{ action: PermissionAction.CREATE, subject: SUBJECT }],
      audit: ({ result }) => ({
        action: 'supplier.create',
        entity: 'Supplier',
        entityId: result.id,
        details: { key: 'supplier_create', params: { name: result.name } },
      }),
    }
  )
}

/** Saves a supplier, and carries a new name and contact details to its parts and markups. */
export async function updateSupplier(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const { id, name, phone, email, notes } = supplierSchema.parse(input)
      if (!id) throw await refusal('notFound')
      const saved = await db.$transaction(async (tx) => {
        const before = await tx.supplier.findFirst({
          where: { id, organizationId },
          select: { name: true },
        })
        if (!before) throw await refusal('notFound')
        const taken = await tx.supplier.findFirst({
          where: { organizationId, id: { not: id }, name: { equals: name, mode: 'insensitive' } },
          select: { id: true },
        })
        if (taken) throw await refusal('duplicateName')
        const contact = { phone: phone || null, email: email || null }
        await tx.supplier.updateMany({
          where: { id, organizationId },
          data: { name, ...contact, notes: notes || null },
        })
        await tx.inventoryPart.updateMany({
          where: { organizationId, supplier: before.name },
          data: { supplier: name, supplierPhone: contact.phone, supplierEmail: contact.email },
        })
        if (before.name !== name) {
          await tx.partMarkup.updateMany({
            where: { organizationId, supplier: before.name },
            data: { supplier: name },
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
        action: 'supplier.update',
        entity: 'Supplier',
        entityId: result.id,
        details: { key: 'supplier_update', params: { name: result.name } },
      }),
    }
  )
}

/** Deletes a supplier no part and no markup names, archived parts included. */
export async function deleteSupplier(id: string) {
  return withAuth(
    async ({ organizationId }) => {
      const deleted = await db.$transaction(async (tx) => {
        const supplier = await tx.supplier.findFirst({
          where: { id, organizationId },
          select: { id: true, name: true },
        })
        if (!supplier) throw await refusal('notFound')
        const where = { organizationId, supplier: supplier.name }
        const [parts, markups] = await Promise.all([
          tx.inventoryPart.count({ where }),
          tx.partMarkup.count({ where }),
        ])
        if (parts > 0 || markups > 0) throw await refusal('inUse')
        await tx.supplier.deleteMany({ where: { id, organizationId } })
        return supplier
      })
      revalidate()
      return deleted
    },
    {
      requiredPermissions: [{ action: PermissionAction.DELETE, subject: SUBJECT }],
      audit: ({ result }) => ({
        action: 'supplier.delete',
        entity: 'Supplier',
        entityId: result.id,
        details: { key: 'supplier_delete', params: { name: result.name } },
      }),
    }
  )
}
