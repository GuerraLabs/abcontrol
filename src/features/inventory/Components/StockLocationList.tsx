'use client'

import { MapPin } from 'lucide-react'
import {
  createStockLocation,
  deleteStockLocation,
  updateStockLocation,
} from '@/features/inventory/Actions/stockLocationActions'
import { CatalogList, type CatalogRights } from './CatalogList'

interface StockLocation {
  id: string
  name: string
  description: string | null
  parts: number
}

export function StockLocationList({
  locations,
  rights,
}: {
  locations: StockLocation[]
  rights: CatalogRights
}) {
  return (
    <CatalogList
      namespace="inventory.stockLocations"
      icon={MapPin}
      rows={locations.map(({ id, name, description, parts }) => ({
        id,
        name,
        parts,
        values: { description: description ?? '' },
      }))}
      fields={[{ key: 'description', type: 'multiline', maxLength: 500 }]}
      rights={rights}
      save={(input) => (input.id ? updateStockLocation(input) : createStockLocation(input))}
      remove={deleteStockLocation}
    />
  )
}
