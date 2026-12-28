import 'server-only'
import { getTranslations } from 'next-intl/server'
import { memberSeats } from '@/features/team/Lib/memberSeats'
import { db, type TxClient } from '@/lib/db'
import { sameEmail } from '@/lib/email-address'
import type { MembershipInput } from '../Schema/adminSchema'

/**
 * Checks that a place in a workshop can be given out, and says what it is
 * called. Asked before anything is written, so a refusal leaves no account
 * behind without the workshop it was made for.
 */
export async function checkMembership({ organizationId, role, roleId }: MembershipInput) {
  const t = await getTranslations('admin.membership.errors')

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  })
  if (!organization) throw new Error(t('organizationNotFound'))

  // The role's id comes from the browser and can be another workshop's.
  const customRole = roleId
    ? await db.role.findFirst({ where: { id: roleId, organizationId }, select: { name: true } })
    : null
  if (roleId && !customRole) throw new Error(t('roleNotFound'))

  // The platform's admin is held to the plan like the workshop itself.
  if ((await memberSeats(organizationId)).full) throw new Error(t('seatsFull'))

  return { organizationName: organization.name, roleLabel: customRole?.name ?? role }
}

/** Seats an account in a workshop and closes the invitation it no longer needs. */
export async function seatMember(
  tx: TxClient,
  user: { id: string; email: string },
  { organizationId, role, roleId }: MembershipInput
) {
  await tx.organizationMember.create({
    data: { userId: user.id, organizationId, role, roleId },
  })
  await tx.teamInvitation.updateMany({
    where: { organizationId, email: sameEmail(user.email), status: 'pending' },
    data: { status: 'accepted' },
  })
}
