import { z } from 'zod'
import {
  BOT_HISTORY_MESSAGES,
  MAX_BOT_HISTORY_MESSAGE_LENGTH,
  MAX_BOT_QUESTION_LENGTH,
} from '../constants'

/** One question to the bot, with what was said just before it. */
export const askInventoryBotSchema = z.object({
  question: z.string().trim().min(1).max(MAX_BOT_QUESTION_LENGTH),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(MAX_BOT_HISTORY_MESSAGE_LENGTH),
      })
    )
    .max(BOT_HISTORY_MESSAGES),
})

export type AskInventoryBotInput = z.infer<typeof askInventoryBotSchema>
export type BotTurn = AskInventoryBotInput['history'][number]

/** What the model may ask of the inventory. Checked before anything is searched. */
export const searchInventoryArgsSchema = z.object({
  query: z.string().trim().max(200).default(''),
  lowStock: z.boolean().default(false),
})

export type SearchInventoryArgs = z.infer<typeof searchInventoryArgsSchema>
