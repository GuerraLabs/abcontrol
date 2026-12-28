'use server'

import { hashPassword } from 'better-auth/crypto'
import { getTranslations } from 'next-intl/server'
import { auditDetails } from '@/lib/audit'
import { db } from '@/lib/db'
import { demoGuard } from '@/lib/demo'
import { sameEmail } from '@/lib/email-address'
import { withSuperAdmin } from '@/lib/with-super-admin'
import { withPlatformAccountLock } from '../Lib/platformAccountLock'
import { checkMembership, seatMember } from '../Lib/platformMembership.server'
import { type CreatePlatformUserInput, createPlatformUserSchema } from '../Schema/adminSchema'

/**
 * Makes an account from the platform admin console, with the password the
 * admin hands over, and seats it in a workshop when one was picked.
 *
 * Written to the database directly rather than through sign-up, which is
 * closed on most installs and would sign the admin in as the new person.
 */
export async function createPlatformUser(input: CreatePlatformUserInput) {
  return withSuperAdmin(
    async (ctx) => {
      demoGuard()
      const { name, email, password, membership } = createPlatformUserSchema.parse(input)
      const t = await getTranslations('admin.createUser.errors')
      const hash = await hashPassword(password)

      return withPlatformAccountLock(ctx.userId, async () => {
        const taken = await db.user.findFirst({
          where: { email: sameEmail(email) },
          select: { id: true },
        })
        if (taken) throw new Error(t('emailTaken'))

        const place = membership ? await checkMembership(membership) : null

        const user = await db.$transaction(async (tx) => {
          const created = await tx.user.create({
            // The admin typed this address; nobody has proved it is theirs. An
            // install that asks for proof asks for it at the first sign-in.
            data: { name, email, emailVerified: false },
            select: { id: true, name: true, email: true },
          })
          await tx.account.create({
            data: {
              accountId: created.id,
              providerId: 'credential',
              userId: created.id,
              password: hash,
            },
          })
          if (membership) await seatMember(tx, created, membership)
          return created
        })

        return { ...user, place }
      })
    },
    {
      audit: ({ id, name, email, place }) => ({
        action: 'platform.createUser',
        entity: 'user',
        entityId: id,
        details: auditDetails(place ? 'platform_createUserInOrganization' : 'platform_createUser', {
          name,
          email,
          ...(place ? { organization: place.organizationName, role: place.roleLabel } : {}),
        }),
      }),
    }
  )
}
