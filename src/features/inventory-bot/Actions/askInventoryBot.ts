'use server'

import { aiFailure } from '@/lib/ai'
import { demoGuard } from '@/lib/demo'
import { withAuth } from '@/lib/with-auth'
import { type BotAnswer, answerInventoryQuestion } from '../Lib/answerInventoryQuestion.server'
import { botTestChatEnabled, INVENTORY_BOT_PERMISSIONS } from '../Lib/testChat.server'
import { type AskInventoryBotInput, askInventoryBotSchema } from '../Schema/inventoryBotSchema'

/** One message typed into the test chat. Read only: nothing is stored. */
export async function askInventoryBot(raw: AskInventoryBotInput) {
  return withAuth<BotAnswer & { ms: number }>(
    async ({ organizationId }) => {
      demoGuard()
      if (!botTestChatEnabled()) throw new Error('The test chat is not available.')
      const input = askInventoryBotSchema.parse(raw)
      const started = Date.now()
      try {
        const answer = await answerInventoryQuestion(organizationId, input)
        return { ...answer, ms: Date.now() - started }
      } catch (error) {
        console.error('[inventory-bot] could not answer:', error)
        throw await aiFailure(error)
      }
    },
    { requiredPermissions: INVENTORY_BOT_PERMISSIONS }
  )
}
