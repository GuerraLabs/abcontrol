'use server'

import { getTranslations } from 'next-intl/server'
import { auditDetails } from '@/lib/audit'
import { db } from '@/lib/db'
import { demoGuard } from '@/lib/demo'
import { withSuperAdmin } from '@/lib/with-super-admin'
import { withPlatformAccountLock } from '../Lib/platformAccountLock'
import { checkMembership, seatMember } from '../Lib/platformMembership.server'
import { type AddUserToOrganizationInput, addUserToOrganizationSchema } from '../Schema/adminSchema'

/** Seats an existing account in any workshop on the platform. */
export async function addUserToOrganization(input: AddUserToOrganizationInput) {
  return withSuperAdmin(
    async (ctx) => {
      demoGuard()
      const { userId, membership } = addUserToOrganizationSchema.parse(input)
      const t = await getTranslations('admin.membership.errors')

      return withPlatformAccountLock(ctx.userId, async () => {
        const user = await db.user.findUnique({
          where: { id: userId },
          select: { id: true, name: true, email: true },
        })
        if (!user) throw new Error(t('userNotFound'))

        const already = await db.organizationMember.findFirst({
          where: { userId, organizationId: membership.organizationId },
          select: { id: true },
        })
        if (already) throw new Error(t('alreadyMember'))

        const place = await checkMembership(membership)
        await db.$transaction((tx) => seatMember(tx, user, membership))

        return { ...user, place }
      })
    },
    {
      audit: ({ id, name, email, place }) => ({
        action: 'platform.addMember',
        entity: 'user',
        entityId: id,
        details: auditDetails('platform_addMember', {
          name,
          email,
          organization: place.organizationName,
          role: place.roleLabel,
        }),
      }),
    }
  )
}
