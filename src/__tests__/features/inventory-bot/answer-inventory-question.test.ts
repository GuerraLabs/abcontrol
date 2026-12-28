// @vitest-environment node
/**
 * The inventory bot answers from what it found in this workshop's inventory:
 * it searches when the model asks, hands back only what staff may read out in
 * a chat, and always ends with an answer instead of searching for ever.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Message = { role: string; content?: string | null; tool_call_id?: string }

const complete = vi.fn()
const sent: Message[][] = []
vi.mock('server-only', () => ({}))
vi.mock('@/lib/ai', () => ({
  aiClient: async () => ({
    fit: (messages: Message[]) => ({ messages, dropped: 0 }),
    complete: (request: { messages: Message[] }) => {
      sent.push([...request.messages])
      return complete(request)
    },
  }),
}))

const where = vi.fn()
vi.mock('@/features/inventory/Lib/inventoryList.server', () => ({
  inventoryListWhere: async (organizationId: string, filters: unknown) => {
    where(organizationId, filters)
    return { organizationId }
  },
}))

const findMany = vi.fn()
const count = vi.fn()
vi.mock('@/lib/db', () => ({
  db: {
    inventoryPart: {
      findMany: (args: unknown) => findMany(args),
      count: (args: unknown) => count(args),
    },
    organization: { findUnique: async () => ({ name: 'Taller Uno' }) },
    appSetting: { findMany: async () => [{ key: 'workshop.currencyCode', value: 'GTQ' }] },
  },
}))

const { answerInventoryQuestion } = await import(
  '@/features/inventory-bot/Lib/answerInventoryQuestion.server'
)

const says = (content: string | null, finish_reason = 'stop') => ({
  model: 'claude-test',
  usage: { prompt_tokens: 10, completion_tokens: 5 },
  choices: [{ finish_reason, message: { role: 'assistant', content } }],
})
const searches = (args: string, finish_reason = 'tool_calls', name = 'search_inventory') => ({
  model: 'claude-test',
  usage: { prompt_tokens: 10, completion_tokens: 5 },
  choices: [
    {
      finish_reason,
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [{ id: 'call', type: 'function', function: { name, arguments: args } }],
      },
    },
  ],
})
const ask = (question = '¿Tenemos pastillas?') =>
  answerInventoryQuestion('org-1', { question, history: [] })
const toolResult = (request: number) => JSON.parse(sent[request].at(-1)?.content ?? '')

const part = {
  name: 'Pastillas Hilux',
  partNumber: 'P-1',
  category: null,
  quantity: 4,
  minQuantity: 1,
  trackStock: true,
  unit: 'jgo',
  sellPrice: 45,
  location: 'B3',
  tags: ['Hilux 2015-2020'],
}

beforeEach(() => {
  vi.clearAllMocks()
  complete.mockReset()
  sent.length = 0
  findMany.mockResolvedValue([part])
  count.mockResolvedValue(1)
})

describe('the inventory bot', () => {
  it('searches this workshop and answers with what it found', async () => {
    complete
      .mockResolvedValueOnce(searches('{"query":"pastilla"}'))
      .mockResolvedValueOnce(says('Sí, 4 jgo en B3.'))

    const result = await ask()

    expect(where).toHaveBeenCalledWith('org-1', { search: 'pastilla', lowStock: false })
    expect(toolResult(1)).toMatchObject({ total: 1, parts: [{ quantity: 4, location: 'B3' }] })
    expect(result).toEqual({
      answer: 'Sí, 4 jgo en B3.',
      incomplete: false,
      searches: [{ query: 'pastilla', lowStock: false, total: 1 }],
      model: 'claude-test',
      tokens: { input: 20, output: 10 },
    })
  })

  it('hands the model prices written in the currency of the workshop, never bare numbers', async () => {
    findMany.mockResolvedValue([part, { ...part, sellPrice: 0 }])
    complete.mockResolvedValueOnce(searches('{"query":"x"}')).mockResolvedValueOnce(says('ok'))
    await ask()
    const [priced, unpriced] = toolResult(1).parts
    expect(priced.price).toMatch(/45/)
    expect(priced.price).toMatch(/GTQ|Q/)
    expect(priced.price).not.toContain('$')
    expect(priced).not.toHaveProperty('sellPrice')
    expect(unpriced.price).toBeNull()
    expect(sent[0][0].content).toContain('GTQ')
  })

  it('finds a part by the plural or without its accent', async () => {
    count.mockResolvedValueOnce(0)
    findMany.mockResolvedValueOnce([])
    complete
      .mockResolvedValueOnce(searches('{"query":"baterias PF-2210"}'))
      .mockResolvedValueOnce(says('ok'))
    await ask()
    expect(where.mock.lastCall?.[1].search).toBe('bater PF-2210')
    expect(toolResult(1)).toMatchObject({ total: 1, approximate: true })
  })

  it('never reads what a part cost or who supplies it', async () => {
    complete.mockResolvedValueOnce(searches('{"query":"x"}')).mockResolvedValueOnce(says('ok'))
    await ask()
    const { select } = findMany.mock.calls[0][0]
    expect(Object.keys(select).filter((key) => /cost|supplier/i.test(key))).toEqual([])
  })

  it('does not report a part the workshop never counts as out of stock', async () => {
    findMany.mockResolvedValue([{ ...part, trackStock: false, quantity: 0 }])
    complete.mockResolvedValueOnce(searches('{"query":"x"}')).mockResolvedValueOnce(says('ok'))
    await ask()
    expect(toolResult(1).parts[0].quantity).toBeNull()
  })

  it('takes the search away from a model that keeps asking, so that it answers', async () => {
    complete.mockImplementation(async (request: { tools?: unknown[] }) =>
      request.tools ? searches('{"query":"x"}') : says('Nada.')
    )
    const result = await ask()
    expect(result.answer).toBe('Nada.')
    expect(result.searches).toHaveLength(4)
  })

  it('ends even when the model never answers', async () => {
    complete.mockResolvedValue(searches('{"query":"x"}'))
    const result = await ask()
    expect(result).toMatchObject({ answer: '', incomplete: true })
    expect(complete).toHaveBeenCalledTimes(5)
  })

  it.each([
    ['broken JSON', '{"query":', 'search_inventory'],
    ['the wrong types', '{"query":5}', 'search_inventory'],
    ['a tool that does not exist', '{"query":"x"}', 'delete_part'],
  ])('tells the model about %s and searches nothing', async (_case, args, name) => {
    complete
      .mockResolvedValueOnce(searches(args, 'tool_calls', name))
      .mockResolvedValueOnce(says('ok'))
    await ask()
    expect(toolResult(1).error).toBeTruthy()
    expect(findMany).not.toHaveBeenCalled()
  })

  it('does not run a search that was cut off, and says the answer is incomplete', async () => {
    complete.mockResolvedValueOnce(searches('{"query":"x"}', 'length'))
    expect(await ask()).toMatchObject({ answer: '', incomplete: true })
    expect(findMany).not.toHaveBeenCalled()
  })
})
