import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ask = vi.fn()
vi.mock('@/features/inventory-bot/Actions/askInventoryBot', () => ({
  askInventoryBot: (input: unknown) => ask(input),
}))

import { InventoryBotChat } from '@/features/inventory-bot/Components/InventoryBotChat'

const answered = (answer: string) => ({
  success: true,
  data: {
    answer,
    incomplete: false,
    searches: [{ query: 'pads', lowStock: false, total: 2 }],
    model: 'claude-test',
    tokens: { input: 20, output: 10 },
    ms: 1500,
  },
})

const type = (text: string) => {
  const field = screen.getByPlaceholderText('Type a message')
  fireEvent.change(field, { target: { value: text } })
  fireEvent.keyDown(field, { key: 'Enter' })
}

beforeEach(() => ask.mockReset())

describe('the inventory bot test chat', () => {
  it('shows the answer and what was searched for it', async () => {
    ask.mockResolvedValue(answered('Yes, 4 sets.'))
    render(<InventoryBotChat />)
    type('Any pads?')
    expect(await screen.findByText('Yes, 4 sets.')).toBeInTheDocument()
    expect(screen.getByText('Any pads?')).toBeInTheDocument()
    expect(screen.getByText(/"pads" · found: 2/)).toBeInTheDocument()
  })

  it('sends what was said before, but not its own error messages', async () => {
    ask
      .mockResolvedValueOnce(answered('Yes.'))
      .mockResolvedValueOnce({ success: false, error: 'Key rejected' })
      .mockResolvedValueOnce(answered('Shelf B3.'))
    render(<InventoryBotChat />)
    type('Any pads?')
    await screen.findByText('Yes.')
    type('Where?')
    await screen.findByText('Key rejected')
    type('Where are they?')
    await screen.findByText('Shelf B3.')
    expect(ask).toHaveBeenLastCalledWith({
      question: 'Where are they?',
      history: [
        { role: 'user', content: 'Any pads?' },
        { role: 'assistant', content: 'Yes.' },
        { role: 'user', content: 'Where?' },
      ],
    })
  })

  it('drops an answer that arrives after the chat was cleared', async () => {
    const { promise, resolve: finish } = Promise.withResolvers<unknown>()
    ask.mockReturnValue(promise)
    render(<InventoryBotChat />)
    type('Any pads?')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the chat' }))
    finish(answered('Too late'))
    await waitFor(() => expect(screen.getByText('Do we have brake pads?')).toBeInTheDocument())
    expect(screen.queryByText('Too late')).not.toBeInTheDocument()
  })
})
