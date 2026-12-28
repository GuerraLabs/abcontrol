import 'server-only'
import { db } from './db'
import { isDemoMode } from './demo'

/**
 * Whether anybody may create an account of their own.
 *
 * Closed unless a super admin has opened it in the admin panel: accounts come
 * from an invitation, and the first one from the SUPERADMIN_* variables. Never
 * open on the demo. An invited person may register either way.
 */
export async function isRegistrationOpen(): Promise<boolean> {
  if (isDemoMode) return false
  const setting = await db.systemSetting.findUnique({
    where: { key: 'registration.disabled' },
    select: { value: true },
  })
  return setting?.value === 'false'
}
