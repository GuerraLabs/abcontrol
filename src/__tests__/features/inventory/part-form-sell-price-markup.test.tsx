/**
 * The part form as somebody adding a part sees it: which fields it has, whose
 * names it offers, and the sell price that fills in from the markup catalogue.
 *
 * A price that appears without being typed has to say where it came from, and
 * it has to be the cost plus the percentage of the supplier and category
 * picked.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Radix measures and captures pointers; jsdom does neither.
const noop = () => undefined
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = noop
    unobserve = noop
    disconnect = noop
  }
)
Element.prototype.scrollIntoView = noop
Element.prototype.hasPointerCapture = () => false
Element.prototype.releasePointerCapture = noop

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))
vi.mock('@/components/glass-modal', () => ({
  useGlassModal: () => ({ open: vi.fn() }),
}))
vi.mock('@/hooks/use-native-camera', () => ({
  useNativeCamera: () => false,
}))
const createInventoryPart = vi.hoisted(() => vi.fn())
vi.mock('@/features/inventory/Actions/inventoryActions', () => ({
  createInventoryPart,
  updateInventoryPart: vi.fn(),
  deleteOrphanedUploads: vi.fn(),
}))
vi.mock('@/features/inventory/Actions/aiAnalyzePartImage', () => ({
  aiAnalyzePartImage: vi.fn(),
}))
const getPartFormOptions = vi.hoisted(() => vi.fn())
vi.mock('@/features/inventory/Actions/getPartFormOptions', () => ({ getPartFormOptions }))

import { InventoryPartForm } from '@/features/inventory/Components/InventoryPartForm'

type FormProps = React.ComponentProps<typeof InventoryPartForm>

const options = {
  suppliers: ['Bosch', 'Denso'],
  locations: ['Shelf A', 'Shelf B'],
  categories: ['Brakes', 'Filters'],
  markups: [
    { supplier: '', category: '', percent: 30 },
    { supplier: 'Bosch', category: '', percent: 50 },
    { supplier: 'Bosch', category: 'Brakes', percent: 100 },
  ],
  canAddSupplier: true,
  canAddLocation: true,
}

async function renderForm(props: Partial<FormProps> = {}, given: Partial<typeof options> = {}) {
  getPartFormOptions.mockResolvedValue({ success: true, data: { ...options, ...given } })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InventoryPartForm open onOpenChange={vi.fn()} {...props} />
    </QueryClientProvider>
  )
  await waitFor(() => expect(getPartFormOptions).toHaveBeenCalled())
}
const typeCost = (value: string) =>
  fireEvent.change(screen.getByLabelText('Unit Cost'), { target: { value } })
const sellPrice = () => (screen.getByLabelText('Sell Price') as HTMLInputElement).value

async function openList(field: string) {
  await userEvent.click(screen.getByLabelText(field))
  return await screen.findByRole('listbox')
}
async function pick(field: string, name: string) {
  await userEvent.click(within(await openList(field)).getByRole('option', { name }))
}

const HINT = /Sell Price fills in at Unit Cost \+/

const savedPart: NonNullable<FormProps['part']> = {
  id: 'part-1',
  partNumber: 'BRK-001',
  barcode: null,
  name: 'Brake pad set',
  description: null,
  category: null,
  quantity: 4,
  minQuantity: 0,
  unit: 'pcs',
  unitCost: 10,
  sellPrice: 25,
  supplier: null,
  supplierPhone: null,
  supplierEmail: null,
  supplierUrl: null,
  imageUrl: null,
  gallery: [],
  location: null,
  tags: [],
}

beforeEach(() => {
  getPartFormOptions.mockReset()
  createInventoryPart.mockReset().mockResolvedValue({ success: true })
})

describe('the fields of the part form', () => {
  it('starts with supplier and category, and has the name in the row of the location', async () => {
    await renderForm()
    const before = (a: string, b: string) =>
      Boolean(
        screen.getByLabelText(a).compareDocumentPosition(screen.getByLabelText(b)) &
          Node.DOCUMENT_POSITION_FOLLOWING
      )
    expect(before('Supplier', 'Category')).toBe(true)
    expect(before('Category', 'Part Number')).toBe(true)
    expect(before('Part Number', 'Name *')).toBe(true)
    expect(before('Name *', 'Location')).toBe(true)
  })

  it('has no supplier link, phone, email or more information', async () => {
    await renderForm()
    expect(screen.queryByLabelText('Supplier Link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Fetch' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Supplier Phone')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Supplier Email')).not.toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).queryByRole('link')).not.toBeInTheDocument()
  })

  it('saves the supplier, category and location picked from the lists', async () => {
    await renderForm()
    await pick('Supplier', 'Bosch')
    await pick('Category', 'Brakes')
    await pick('Location', 'Shelf B')
    fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Pads' } })
    await userEvent.click(screen.getByRole('button', { name: 'Add Part' }))
    expect(createInventoryPart.mock.calls[0][0]).toMatchObject({
      name: 'Pads',
      supplier: 'Bosch',
      category: 'Brakes',
      location: 'Shelf B',
    })
  })

  it('offers to add a supplier only to somebody who may', async () => {
    await renderForm({}, { canAddSupplier: false })
    await openList('Supplier')
    await userEvent.type(screen.getByRole('combobox', { expanded: true }), 'Valeo')
    expect(await screen.findByText('No suppliers found')).toBeInTheDocument()
    expect(screen.queryByText('Create "Valeo"')).not.toBeInTheDocument()
  })
})

describe('sell price on the inventory part form', () => {
  it('fills in at the markup for everything, and says where it comes from', async () => {
    await renderForm()
    expect(
      await screen.findByText(
        'Sell Price fills in at Unit Cost + 30%. Type a price to set your own. To change the percentage, use Apply Markup on the Inventory page.'
      )
    ).toBeInTheDocument()
    typeCost('10')
    expect(sellPrice()).toBe('13')
  })

  it('follows the supplier and category picked, also after the cost was typed', async () => {
    await renderForm()
    await screen.findByText(HINT)
    typeCost('10')
    await pick('Supplier', 'Bosch')
    expect(sellPrice()).toBe('15')
    await pick('Category', 'Brakes')
    expect(sellPrice()).toBe('20')
  })

  it('says nothing about a markup when there is none', async () => {
    await renderForm({}, { markups: [] })
    typeCost('10')
    expect(sellPrice()).toBe('10')
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()
  })

  it('leaves a price that was set by hand alone, and does not claim to fill it in', async () => {
    await renderForm({ part: savedPart })
    await pick('Supplier', 'Bosch')
    typeCost('40')
    expect(sellPrice()).toBe('25')
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()
  })
})
