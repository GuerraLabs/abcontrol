import 'server-only'
import { PermissionAction, type PermissionInput, PermissionSubject } from '@/lib/permissions'

/**
 * The chat page is a bench for trying the bot before it has a phone number. It
 * shows what the bot searched for and what it cost, so it is for development
 * only: any production build answers 404 and its action refuses.
 */
export function botTestChatEnabled(): boolean {
  return process.env.NODE_ENV !== 'production'
}

/** Asking the bot is asking the AI to read the inventory, so it takes both. */
export const INVENTORY_BOT_PERMISSIONS: PermissionInput[] = [
  { action: PermissionAction.READ, subject: PermissionSubject.AI_ASSISTANT },
  { action: PermissionAction.READ, subject: PermissionSubject.INVENTORY },
]
