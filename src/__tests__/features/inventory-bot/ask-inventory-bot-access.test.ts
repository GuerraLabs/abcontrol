// @vitest-environment node
/** The test chat spends the workshop's AI credit, so who may use it, and where, is checked. */
import { afterEach, describe, expect, it, vi } from 'vitest'

const withAuth = vi.fn(async (action: (ctx: unknown) => unknown, _options?: unknown) => {
  try {
    return { success: true, data: await action({ organizationId: 'org-1' }) }
  } catch (error) {
    return { success: false, error: (error as Error).message }
  }
})
const answer = vi.fn(async () => ({ answer: 'ok' }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/with-auth', () => ({ withAuth }))
vi.mock('@/lib/ai', () => ({ aiFailure: async (error: unknown) => error }))
vi.mock('@/features/inventory-bot/Lib/answerInventoryQuestion.server', () => ({
  answerInventoryQuestion: answer,
}))

const { askInventoryBot } = await import('@/features/inventory-bot/Actions/askInventoryBot')

afterEach(() => {
  vi.unstubAllEnvs()
  answer.mockClear()
})

describe('asking through the test chat', () => {
  it('takes both the AI and the inventory permission', async () => {
    expect((await askInventoryBot({ question: 'pads?', history: [] })).success).toBe(true)
    expect(withAuth.mock.lastCall?.[1]).toEqual({
      requiredPermissions: [
        { action: 'read', subject: 'ai_assistant' },
        { action: 'read', subject: 'inventory' },
      ],
    })
  })

  it('is refused in production', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect((await askInventoryBot({ question: 'pads?', history: [] })).success).toBe(false)
    expect(answer).not.toHaveBeenCalled()
  })

  it('refuses an empty question before the model is asked', async () => {
    expect((await askInventoryBot({ question: '   ', history: [] })).success).toBe(false)
    expect(answer).not.toHaveBeenCalled()
  })
})
