'use client'

import { Truck } from 'lucide-react'
import {
  createSupplier,
  deleteSupplier,
  updateSupplier,
} from '@/features/inventory/Actions/supplierActions'
import { CatalogList, type CatalogRights } from './CatalogList'

interface Supplier {
  id: string
  name: string
  phone: string | null
  email: string | null
  notes: string | null
  parts: number
}

export function SupplierList({
  suppliers,
  rights,
}: {
  suppliers: Supplier[]
  rights: CatalogRights
}) {
  return (
    <CatalogList
      namespace="inventory.suppliers"
      icon={Truck}
      rows={suppliers.map(({ id, name, phone, email, notes, parts }) => ({
        id,
        name,
        parts,
        values: { phone: phone ?? '', email: email ?? '', notes: notes ?? '' },
      }))}
      fields={[
        { key: 'phone', type: 'tel', maxLength: 50 },
        { key: 'email', type: 'email', maxLength: 200 },
        { key: 'notes', type: 'multiline', maxLength: 2000 },
      ]}
      rights={rights}
      save={(input) => (input.id ? updateSupplier(input) : createSupplier(input))}
      remove={deleteSupplier}
    />
  )
}
