// @vitest-environment node
/**
 * What the server does when a super admin makes an account or places one in a
 * workshop, whatever the screen sent.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import enAdmin from '../../../../messages/en/admin.json'

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  account: { create: vi.fn() },
  organization: { findUnique: vi.fn() },
  organizationMember: { findFirst: vi.fn(), create: vi.fn() },
  role: { findFirst: vi.fn() },
  teamInvitation: { updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  $executeRaw: vi.fn(),
  $transaction: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ db }))
const getCachedSession = vi.hoisted(() => vi.fn())
vi.mock('@/lib/cached-session', () => ({ getCachedSession }))
vi.mock('@/lib/session-scope', () => ({ sessionOrganizationScope: () => null }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: string) => (key: string) =>
    `${namespace}.${key}`
      .split('.')
      .slice(1)
      .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], enAdmin),
}))
const memberSeats = vi.hoisted(() => vi.fn())
vi.mock('@/features/team/Lib/memberSeats', () => ({ memberSeats }))
const demoGuard = vi.hoisted(() => vi.fn())
vi.mock('@/lib/demo', () => ({ demoGuard }))
vi.mock('better-auth/crypto', () => ({
  hashPassword: async (password: string) => `hash:${password}`,
}))

import { addUserToOrganization } from '@/features/admin/Actions/addUserToOrganization'
import { createPlatformUser } from '@/features/admin/Actions/createPlatformUser'
import { getOrganizationRoles } from '@/features/admin/Actions/getOrganizationRoles'

const PASSWORD = 'test-only-password'
const kari = { name: ' Kari Nordmann ', email: ' Kari@Example.com ', password: PASSWORD }

let callerIsAdmin = true

beforeEach(() => {
  vi.resetAllMocks()
  callerIsAdmin = true
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  getCachedSession.mockResolvedValue({
    user: { id: 'boss', name: 'Boss', email: 'boss@example.com' },
    session: {},
  })
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db))
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
    if (where.id === 'boss') return { isSuperAdmin: callerIsAdmin }
    if (where.id === 'ola') return { id: 'ola', name: 'Ola', email: 'ola@example.com' }
    return null
  })
  db.user.findFirst.mockResolvedValue(null)
  db.user.create.mockImplementation(
    async ({ data }: { data: { name: string; email: string } }) => ({
      id: 'new',
      name: data.name,
      email: data.email,
    })
  )
  db.organization.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === 'org' ? { name: 'Nordmann Bil' } : null
  )
  db.role.findFirst.mockImplementation(
    async ({ where }: { where: { id: string; organizationId: string } }) =>
      where.id === 'desk' && where.organizationId === 'org' ? { name: 'Front desk' } : null
  )
  db.organizationMember.findFirst.mockResolvedValue(null)
  memberSeats.mockResolvedValue({ used: 1, limit: 5, full: false })
})

const auditRow = () => db.auditLog.create.mock.calls[0]?.[0].data

function expectNothingWritten() {
  expect(db.user.create).not.toHaveBeenCalled()
  expect(db.account.create).not.toHaveBeenCalled()
  expect(db.organizationMember.create).not.toHaveBeenCalled()
  expect(db.auditLog.create).not.toHaveBeenCalled()
}

describe('creating a user', () => {
  it('makes an ordinary account that signs in with the password given', async () => {
    const result = await createPlatformUser(kari)

    expect(result).toMatchObject({ success: true, data: { id: 'new', name: 'Kari Nordmann' } })
    // Not a super admin, and an address nobody has proved is not called proved.
    expect(db.user.create.mock.calls[0][0].data).toEqual({
      name: 'Kari Nordmann',
      email: 'kari@example.com',
      emailVerified: false,
    })
    expect(db.account.create.mock.calls[0][0].data).toEqual({
      accountId: 'new',
      userId: 'new',
      providerId: 'credential',
      password: `hash:${PASSWORD}`,
    })
    expect(db.organizationMember.create).not.toHaveBeenCalled()
  })

  it('records who was made, and never the password', async () => {
    await createPlatformUser(kari)

    expect(auditRow()).toMatchObject({ userId: 'boss', action: 'platform.createUser' })
    expect(JSON.stringify(auditRow())).not.toContain(PASSWORD)
  })

  it('can place them in a workshop with one of its roles in the same step', async () => {
    const result = await createPlatformUser({
      ...kari,
      membership: { organizationId: 'org', role: 'member', roleId: 'desk' },
    })

    expect(result.success).toBe(true)
    expect(db.organizationMember.create).toHaveBeenCalledWith({
      data: { userId: 'new', organizationId: 'org', role: 'member', roleId: 'desk' },
    })
    expect(auditRow().metadata.details).toEqual({
      key: 'platform_createUserInOrganization',
      params: {
        name: 'Kari Nordmann',
        email: 'kari@example.com',
        organization: 'Nordmann Bil',
        role: 'Front desk',
      },
    })
  })

  it('refuses an email that has an account, however it is capitalised', async () => {
    db.user.findFirst.mockResolvedValue({ id: 'other' })
    const result = await createPlatformUser(kari)

    expect(result).toEqual({
      success: false,
      error: 'There is already a user with this email.',
    })
    expect(db.user.findFirst.mock.calls[0][0].where.email.mode).toBe('insensitive')
    expectNothingWritten()
  })

  it('makes no account when the workshop cannot take them', async () => {
    memberSeats.mockResolvedValue({ used: 5, limit: 5, full: true })
    const result = await createPlatformUser({
      ...kari,
      membership: { organizationId: 'org', role: 'admin' },
    })

    expect(result).toEqual({
      success: false,
      error: 'The organization has no free seats on its plan.',
    })
    expectNothingWritten()
  })

  it.each([
    ['a short password', { ...kari, password: 'short' }],
    ['something that is not an email', { ...kari, email: 'kari@example' }],
    ['no name', { ...kari, name: '  ' }],
  ])('refuses %s', async (_, input) => {
    expect((await createPlatformUser(input)).success).toBe(false)
    expectNothingWritten()
  })

  it('is refused for anyone who is not a super admin', async () => {
    callerIsAdmin = false
    expect(await createPlatformUser(kari)).toEqual({ success: false, error: 'Forbidden' })
    expectNothingWritten()
  })

  it('is refused on the demo', async () => {
    demoGuard.mockImplementation(() => {
      throw new Error('demo')
    })
    expect(await createPlatformUser(kari)).toEqual({ success: false, error: 'demo' })
    expectNothingWritten()
  })
})

describe('adding a user to a workshop', () => {
  const place = { organizationId: 'org', role: 'admin' as const }

  it('seats them, closes their open invitation and records it', async () => {
    const result = await addUserToOrganization({ userId: 'ola', membership: place })

    expect(result.success).toBe(true)
    expect(db.organizationMember.create).toHaveBeenCalledWith({
      data: { userId: 'ola', organizationId: 'org', role: 'admin', roleId: undefined },
    })
    expect(db.teamInvitation.updateMany.mock.calls[0][0]).toMatchObject({
      where: { organizationId: 'org', status: 'pending', email: { equals: 'ola@example.com' } },
      data: { status: 'accepted' },
    })
    expect(auditRow()).toMatchObject({ action: 'platform.addMember', entityId: 'ola' })
  })

  it('refuses somebody who is there already', async () => {
    db.organizationMember.findFirst.mockResolvedValue({ id: 'm1' })
    expect(await addUserToOrganization({ userId: 'ola', membership: place })).toEqual({
      success: false,
      error: 'This user is already a member of the organization.',
    })
    expectNothingWritten()
  })

  it('refuses a role that belongs to another workshop', async () => {
    const result = await addUserToOrganization({
      userId: 'ola',
      membership: { organizationId: 'org', role: 'member', roleId: 'someone-elses' },
    })
    expect(result.error).toBe('This role no longer exists in the organization.')
    expectNothingWritten()
  })

  it('refuses a user or a workshop that is gone', async () => {
    expect((await addUserToOrganization({ userId: 'gone', membership: place })).error).toBe(
      'This user no longer exists.'
    )
    expect(
      (
        await addUserToOrganization({
          userId: 'ola',
          membership: { ...place, organizationId: 'gone' },
        })
      ).error
    ).toBe('This organization no longer exists.')
    expectNothingWritten()
  })

  it('does not hand out ownership', async () => {
    const result = await addUserToOrganization({
      userId: 'ola',
      membership: { organizationId: 'org', role: 'owner' as never },
    })
    expect(result.success).toBe(false)
    expectNothingWritten()
  })

  it('is refused for anyone who is not a super admin, and so are the roles', async () => {
    callerIsAdmin = false
    expect(await addUserToOrganization({ userId: 'ola', membership: place })).toEqual({
      success: false,
      error: 'Forbidden',
    })
    expect(await getOrganizationRoles('org')).toEqual({ success: false, error: 'Forbidden' })
    expectNothingWritten()
  })
})
