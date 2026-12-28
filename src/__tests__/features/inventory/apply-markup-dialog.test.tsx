/**
 * Tests for the markup catalogue opened from the inventory list.
 *
 * It takes percentages, never multipliers: a workshop typed 30 for "30%" into
 * the old multiplier field and had a part that cost 10 priced at 300. Each
 * supplier and category can only have one, and nothing reprices the parts in
 * stock unless asked to.
 */

import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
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

const savePartMarkups = vi.hoisted(() => vi.fn())
const getPartFormOptions = vi.hoisted(() => vi.fn())
const openModal = vi.hoisted(() => vi.fn())
vi.mock('@/features/inventory/Actions/partMarkupActions', () => ({ savePartMarkups }))
vi.mock('@/features/inventory/Actions/getPartFormOptions', () => ({ getPartFormOptions }))
vi.mock('@/components/glass-modal', () => ({ useGlassModal: () => ({ open: openModal }) }))

import { ApplyMarkupDialog } from '@/features/inventory/Components/ApplyMarkupDialog'

type Rule = { supplier: string; category: string; percent: number }

function Harness({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open dialog
      </button>
      <ApplyMarkupDialog open={open} onOpenChange={setOpen} initialPercent={30} onSaved={onSaved} />
    </>
  )
}

async function open(markups: Rule[] = []) {
  getPartFormOptions.mockResolvedValue({
    success: true,
    data: {
      suppliers: ['Bosch', 'Denso'],
      locations: [],
      categories: ['Brakes'],
      markups,
      canAddSupplier: true,
      canAddLocation: true,
    },
  })
  const onSaved = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Harness onSaved={onSaved} />
    </QueryClientProvider>
  )
  await screen.findByRole('button', { name: 'Save' })
  return onSaved
}

const rows = () => within(screen.getByRole('dialog')).getAllByRole('spinbutton')
const button = (name: string) => screen.getByRole('button', { name })
async function pick(field: string, row: number, name: string) {
  await userEvent.click(screen.getAllByLabelText(field)[row])
  await userEvent.click(await screen.findByRole('option', { name }))
}
async function type(row: number, value: string) {
  await userEvent.clear(rows()[row])
  if (value) await userEvent.type(rows()[row], value)
}

beforeEach(() => {
  savePartMarkups.mockReset().mockResolvedValue({ success: true, data: { updated: 3 } })
  getPartFormOptions.mockReset()
  openModal.mockReset()
})

describe('the markup catalogue', () => {
  it("starts from the workshop's default markup, for every supplier and category", async () => {
    await open()
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveValue(30)
    expect(screen.getByText('All suppliers')).toBeInTheDocument()
    expect(screen.getByText('All categories')).toBeInTheDocument()
  })

  it('saves a markup per supplier and category without touching the parts', async () => {
    const onSaved = await open([{ supplier: '', category: '', percent: 30 }])
    await userEvent.click(button('Add markup'))
    await pick('Supplier', 1, 'Bosch')
    await pick('Category', 1, 'Brakes')
    await type(1, '45')
    await userEvent.click(button('Save'))

    expect(savePartMarkups).toHaveBeenCalledWith({
      rules: [
        { supplier: '', category: '', percent: 30 },
        { supplier: 'Bosch', category: 'Brakes', percent: 45 },
      ],
      apply: false,
      overrideExisting: false,
    })
    expect(onSaved).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('does not let the same supplier and category have two', async () => {
    await open([{ supplier: 'Bosch', category: '', percent: 30 }])
    await userEvent.click(button('Add markup'))
    await type(1, '50')
    expect(button('Save')).toBeEnabled()

    await pick('Supplier', 1, 'Bosch')
    expect(
      screen.getAllByText('This supplier and category already have a markup.').length
    ).toBeGreaterThan(0)
    expect(button('Save')).toBeDisabled()
    expect(button('Save and apply to parts')).toBeDisabled()
  })

  it('leaves priced parts alone unless told to override them', async () => {
    await open()
    expect(screen.getByText('Only parts without a sell price will be updated.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch'))
    await userEvent.click(button('Save and apply to parts'))
    expect(savePartMarkups).toHaveBeenCalledWith(
      expect.objectContaining({ apply: true, overrideExisting: true })
    )
  })

  it.each(['', '-100'])('cannot be saved with a markup of %j, and says why', async (value) => {
    await open()
    await type(0, value)
    expect(screen.getByText('The markup must be higher than -100%.')).toBeInTheDocument()
    expect(button('Save')).toBeDisabled()
  })

  it('can be emptied, which leaves nothing to apply', async () => {
    await open([{ supplier: '', category: '', percent: 30 }])
    await userEvent.click(button('Remove markup'))
    expect(button('Save and apply to parts')).toBeDisabled()
    await userEvent.click(button('Save'))
    expect(savePartMarkups).toHaveBeenCalledWith(expect.objectContaining({ rules: [] }))
  })

  it('forgets what was typed and then cancelled', async () => {
    await open([{ supplier: '', category: '', percent: 30 }])
    await type(0, '300')
    await userEvent.click(button('Cancel'))
    expect(savePartMarkups).not.toHaveBeenCalled()
    await userEvent.click(button('open dialog'))
    await screen.findByRole('button', { name: 'Save' })
    expect(rows()[0]).toHaveValue(30)
  })

  it('stays open and reports it when it could not be saved', async () => {
    savePartMarkups.mockResolvedValue({ success: false, error: 'No permission' })
    const onSaved = await open()
    await userEvent.click(button('Save'))
    expect(openModal).toHaveBeenCalledWith('error', 'Error', 'No permission')
    expect(onSaved).not.toHaveBeenCalled()
    expect(rows()).toHaveLength(1)
  })

  it('cannot be dismissed or saved again while a save is going', async () => {
    let finish: (result: unknown) => void = noop
    savePartMarkups.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      })
    )
    await open()
    await userEvent.click(button('Save and apply to parts'))
    expect(button('Save')).toBeDisabled()
    expect(button('Cancel')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    finish({ success: true, data: { updated: 3 } })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(savePartMarkups).toHaveBeenCalledTimes(1)
  })
})
