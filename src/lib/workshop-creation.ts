import 'server-only'
import { db } from './db'
import { sessionOrganizationScope } from './session-scope'

/** The refusal for anybody but a super admin, who alone may create workshops. */
export const SUPER_ADMIN_CREATES_WORKSHOPS_MESSAGE = 'Only a super admin can create a company.'

/**
 * Whether this session may open a workshop at all: only a super admin's may,
 * and never one bound to a single workshop (lib/session-scope.ts). How many
 * the plan or the licence allows is a question of its own
 * (`organizationAllowance`).
 */
export async function mayCreateWorkshops(session: {
  user: { id: string }
  session?: { organizationId?: string | null } | null
}): Promise<boolean> {
  if (sessionOrganizationScope(session)) return false
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { isSuperAdmin: true },
  })
  return user?.isSuperAdmin === true
}
