/**
 * A super admin making an account, on a real PostgreSQL and the real Better
 * Auth (`npm run test:db` with E2E_DATABASE_URL set).
 *
 * The account is written to the database directly, not through sign-up, so only
 * this can say that the sign-in page accepts what was written: the unit tests
 * mock both ends. It makes its own people and workshop and removes them again.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const url = process.env.E2E_DATABASE_URL ?? ''
const databaseName = url.split('/').pop()?.split('?')[0]?.toLowerCase() ?? ''
if (url && !/test|e2e/.test(databaseName)) {
  throw new Error(
    `Refusing to use database "${databaseName}": its name must say test or e2e, like the rest of this suite.`
  )
}

// Set before the app's modules load, so the client connects to the test database.
process.env.DATABASE_URL = url
process.env.BETTER_AUTH_SECRET ||= 'db-test-secret-that-is-long-enough-to-sign-with'

const caller = vi.hoisted(() => ({ id: '' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }),
}))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))
vi.mock('@/lib/cached-session', () => ({
  getCachedSession: async () => ({ user: { id: caller.id }, session: {} }),
}))
vi.mock('@/lib/account-mail', () => ({ sendAccountMail: vi.fn(async () => undefined) }))

const stamp = randomUUID().slice(0, 8)
const EMAIL = `made-by-admin-${stamp}@example.com`
const PASSWORD = `First-pass-${stamp}`

let db: typeof import('@/lib/db')['db']
let organizationId = ''
let otherOrganizationId = ''
let roleId = ''

beforeAll(async () => {
  db = (await import('@/lib/db')).db
  caller.id = (
    await db.user.create({
      data: { name: 'Boss', email: `boss-${stamp}@example.com`, isSuperAdmin: true },
    })
  ).id
  organizationId = (await db.organization.create({ data: { name: `One ${stamp}` } })).id
  otherOrganizationId = (await db.organization.create({ data: { name: `Two ${stamp}` } })).id
  roleId = (await db.role.create({ data: { name: 'Front desk', organizationId } })).id
})

afterAll(async () => {
  await db.organization.deleteMany({ where: { id: { in: [organizationId, otherOrganizationId] } } })
  await db.auditLog.deleteMany({ where: { userId: caller.id } })
  await db.user.deleteMany({ where: { email: { endsWith: `-${stamp}@example.com` } } })
  await db.$disconnect()
})

it('makes an account that can sign in, seated in the workshops it was given', async () => {
  const { createPlatformUser } = await import('@/features/admin/Actions/createPlatformUser')
  const { addUserToOrganization } = await import('@/features/admin/Actions/addUserToOrganization')
  const { auth } = await import('@/lib/auth')

  const made = await createPlatformUser({
    name: 'Kari',
    email: EMAIL.toUpperCase(),
    password: PASSWORD,
    membership: { organizationId, role: 'member', roleId },
  })
  expect(made.error).toBeUndefined()
  const userId = made.data?.id ?? ''

  const signedIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } })
  expect(signedIn.user.id).toBe(userId)
  await expect(
    auth.api.signInEmail({ body: { email: EMAIL, password: `${PASSWORD}-not` } })
  ).rejects.toThrow()

  // The same address again, and the same workshop again, change nothing.
  const again = await createPlatformUser({ name: 'Kari', email: EMAIL, password: PASSWORD })
  expect(again).toEqual({ success: false, error: 'emailTaken' })
  const place = { organizationId, role: 'admin' as const }
  expect(await addUserToOrganization({ userId, membership: place })).toEqual({
    success: false,
    error: 'alreadyMember',
  })

  // The first workshop's role cannot be carried into the second.
  const elsewhere = { organizationId: otherOrganizationId, role: 'member' as const, roleId }
  expect((await addUserToOrganization({ userId, membership: elsewhere })).error).toBe(
    'roleNotFound'
  )
  expect(
    (
      await addUserToOrganization({
        userId,
        membership: { ...place, organizationId: otherOrganizationId },
      })
    ).success
  ).toBe(true)

  const seats = await db.organizationMember.findMany({
    where: { userId },
    select: { organizationId: true, role: true, roleId: true },
  })
  expect(seats).toHaveLength(2)
  expect(seats).toContainEqual({ organizationId, role: 'member', roleId })
  expect(seats).toContainEqual({
    organizationId: otherOrganizationId,
    role: 'admin',
    roleId: null,
  })
})
