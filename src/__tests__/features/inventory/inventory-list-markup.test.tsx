/**
 * How the inventory list ties the markup catalogue to the Add Part form.
 *
 * A markup that had just been applied used to reach the form only once the
 * page had been read again, so a part added straight away filled in at the
 * old one. A percentage typed and then cancelled must not reach it at all.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

type Rule = { supplier: string; category: string; percent: number }
/** The catalogue as the server holds it. */
const saved = vi.hoisted(() => ({ markups: [] as unknown[] }))
const savePartMarkups = vi.hoisted(() => vi.fn())
const refresh = vi.fn()

// The Track stock switch sits in the form, and Radix measures a switch in a
// form; jsdom has no ResizeObserver.
class NoResize {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}
vi.stubGlobal('ResizeObserver', NoResize)

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/inventory',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/glass-modal', () => ({
  useGlassModal: () => ({ open: vi.fn() }),
}))
vi.mock('@/components/confirm-dialog', () => ({
  useConfirm: () => vi.fn(),
}))
vi.mock('@/hooks/use-native-camera', () => ({
  useNativeCamera: () => false,
}))
vi.mock('@/hooks/use-hardware-scanner', () => ({
  useHardwareScanner: vi.fn(),
}))
vi.mock('@/hooks/use-remembered-sort', () => ({
  useRememberedSort: vi.fn(),
}))
vi.mock('@/components/barcode-scanner-dialog', () => ({
  BarcodeScannerDialog: () => null,
}))
vi.mock('@/features/inventory/Components/BarcodeScanActionDialog', () => ({
  BarcodeScanActionDialog: () => null,
}))
vi.mock('@/features/inventory/Actions/lookupPartByBarcode', () => ({
  lookupPartByBarcode: vi.fn(),
}))
vi.mock('@/features/inventory/Actions/aiAnalyzePartImage', () => ({
  aiAnalyzePartImage: vi.fn(),
}))
vi.mock('@/features/inventory/Actions/inventoryActions', () => ({
  createInventoryPart: vi.fn(),
  updateInventoryPart: vi.fn(),
  deleteInventoryPart: vi.fn(),
  deleteInventoryParts: vi.fn(),
  deleteOrphanedUploads: vi.fn(),
}))
vi.mock('@/features/inventory/Actions/partMarkupActions', () => ({ savePartMarkups }))
vi.mock('@/features/inventory/Actions/getPartFormOptions', () => ({
  getPartFormOptions: async () => ({
    success: true,
    data: {
      suppliers: [],
      locations: [],
      categories: [],
      markups: saved.markups,
      canAddSupplier: true,
      canAddLocation: true,
    },
  }),
}))

vi.mock('@/features/inventory/Actions/getInventoryRows', () => ({ getInventoryRows: vi.fn() }))

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { InventoryClient } from '@/app/(authenticated)/inventory/inventory-client'

const emptyList = { rows: [], nextCursor: null, total: 0, renderId: 'render-1' }

function renderList(props: Partial<React.ComponentProps<typeof InventoryClient>> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InventoryClient data={emptyList} search="" category="" categories={[]} {...props} />
    </QueryClientProvider>
  )
}

/** Opens the catalogue, types a percentage for everything and presses the named button. */
async function markup(percent: string, name: 'Save' | 'Cancel') {
  await userEvent.click(screen.getByRole('button', { name: 'Apply Markup' }))
  const dialog = screen.getByRole('dialog')
  const field = await within(dialog).findByRole('spinbutton')
  const openedWith = (field as HTMLInputElement).value
  await userEvent.clear(field)
  await userEvent.type(field, percent)
  await userEvent.click(within(dialog).getByRole('button', { name }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  return openedWith
}

/** Opens Add Part, types a cost and expects the sell price that fills in. */
async function expectSellPrice(cost: string, price: string) {
  await userEvent.click(screen.getAllByRole('button', { name: /add part/i })[0])
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Unit Cost'), { target: { value: cost } })
  await waitFor(() =>
    expect(within(dialog).getByLabelText('Sell Price')).toHaveValue(Number(price))
  )
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
}

beforeEach(() => {
  saved.markups = []
  savePartMarkups.mockReset().mockImplementation(async ({ rules }: { rules: Rule[] }) => {
    saved.markups = rules
    return { success: true, data: { updated: 0 } }
  })
  refresh.mockReset()
})

describe('markup on the inventory list', () => {
  it('prices the very next part with a markup that was just saved', async () => {
    renderList({ applyMarkupPercent: 0 })
    await markup('30', 'Save')
    expect(refresh).toHaveBeenCalled()
    await expectSellPrice('10', '13')
    expect(await markup('45', 'Cancel')).toBe('30')
  })

  it('does not price a part with a markup that was typed and then cancelled', async () => {
    saved.markups = [{ supplier: '', category: '', percent: 30 }]
    renderList({ applyMarkupPercent: 30 })
    await markup('300', 'Cancel')
    expect(savePartMarkups).not.toHaveBeenCalled()
    await expectSellPrice('10', '13')
  })

  it("offers the workshop's Default Markup % while the catalogue is empty, without using it", async () => {
    renderList({ applyMarkupPercent: 30 })
    expect(await markup('30', 'Cancel')).toBe('30')
    await expectSellPrice('10', '10')
  })
})
