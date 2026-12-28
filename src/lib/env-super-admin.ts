import 'server-only'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { db } from './db'
import { normalizeEmailAddress, sameEmail } from './email-address'
import { createLogger } from './logger'
import { checkPassword } from './password-rules'

/**
 * The platform's super admin, from SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD and
 * SUPERADMIN_NAME, put in place at every start.
 *
 * Sign-up is closed by default, so this is how the first account comes to be.
 * The variables decide: an account with that address is made a super admin, and
 * a password that differs is set to the one given, which signs out whoever was
 * in with the old one. Removing the variables leaves the account as it is.
 *
 * Nothing here may stop the app from starting, and nothing prints the password.
 */
export async function ensureEnvSuperAdmin(): Promise<void> {
  const log = createLogger('super-admin')
  try {
    const given = process.env.SUPERADMIN_EMAIL?.trim()
    const password = process.env.SUPERADMIN_PASSWORD ?? ''
    if (!given && !password) {
      if ((await db.user.count({ where: { isSuperAdmin: true } })) === 0) {
        log.warn(
          'There is no super admin. Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD and restart to create one'
        )
      }
      return
    }

    const email = normalizeEmailAddress(given)
    if (!email) {
      log.error('SUPERADMIN_EMAIL is not an email address, no super admin was set up')
      return
    }
    if (checkPassword(password).status !== 'ok') {
      log.error('SUPERADMIN_PASSWORD must be 8 to 128 characters, no super admin was set up')
      return
    }

    const existing = await db.user.findFirst({
      where: { email: sameEmail(email) },
      select: {
        id: true,
        isSuperAdmin: true,
        accounts: {
          where: { providerId: 'credential' },
          select: { id: true, password: true },
          take: 1,
        },
      },
    })

    if (!existing) {
      const hash = await hashPassword(password)
      await db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            name: process.env.SUPERADMIN_NAME?.trim() || 'Super Admin',
            emailVerified: true,
            isSuperAdmin: true,
            termsAcceptedAt: new Date(),
          },
          select: { id: true },
        })
        await tx.account.create({
          data: {
            accountId: user.id,
            providerId: 'credential',
            userId: user.id,
            password: hash,
          },
        })
      })
      log.info('Super admin created from SUPERADMIN_EMAIL')
      return
    }

    if (!existing.isSuperAdmin) {
      await db.user.update({ where: { id: existing.id }, data: { isSuperAdmin: true } })
      log.info('The account of SUPERADMIN_EMAIL is now a super admin')
    }

    const [credential] = existing.accounts
    const matches =
      Boolean(credential?.password) &&
      (await verifyPassword({ hash: credential.password ?? '', password }).catch(() => false))
    if (matches) return

    const hash = await hashPassword(password)
    await db.$transaction([
      credential
        ? db.account.update({ where: { id: credential.id }, data: { password: hash } })
        : db.account.create({
            data: {
              accountId: existing.id,
              providerId: 'credential',
              userId: existing.id,
              password: hash,
            },
          }),
      db.session.deleteMany({ where: { userId: existing.id } }),
    ])
    log.info('The super admin now signs in with SUPERADMIN_PASSWORD')
  } catch (error) {
    log.error('The super admin could not be set up', { error })
  }
}
