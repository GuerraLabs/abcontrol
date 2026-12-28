// @vitest-environment node
/** The super admin that the SUPERADMIN_* variables put in place at start. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  user: { count: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  account: { create: vi.fn(), update: vi.fn() },
  session: { deleteMany: vi.fn() },
  $transaction: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ db }))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => log }))
vi.mock('better-auth/crypto', () => ({
  hashPassword: async (password: string) => `hash:${password}`,
  verifyPassword: async ({ hash, password }: { hash: string; password: string }) =>
    hash === `hash:${password}`,
}))

import { ensureEnvSuperAdmin } from '@/lib/env-super-admin'

const PASSWORD = 'test-only-password'
const account = (values: Record<string, unknown> = {}) => ({
  id: 'u1',
  isSuperAdmin: true,
  accounts: [{ id: 'a1', password: `hash:${PASSWORD}` }],
  ...values,
})

beforeEach(() => {
  vi.resetAllMocks()
  db.$transaction.mockImplementation(async (work: unknown) =>
    typeof work === 'function' ? work(db) : Promise.all(work as Promise<unknown>[])
  )
  db.user.create.mockResolvedValue({ id: 'new' })
  vi.stubEnv('SUPERADMIN_EMAIL', 'Boss@Example.com')
  vi.stubEnv('SUPERADMIN_PASSWORD', PASSWORD)
  vi.stubEnv('SUPERADMIN_NAME', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('ensureEnvSuperAdmin', () => {
  it('creates the account, ready to sign in', async () => {
    db.user.findFirst.mockResolvedValue(null)
    await ensureEnvSuperAdmin()
    expect(db.user.create.mock.calls[0][0].data).toMatchObject({
      email: 'boss@example.com',
      isSuperAdmin: true,
      emailVerified: true,
    })
    expect(db.account.create.mock.calls[0][0].data).toMatchObject({
      userId: 'new',
      providerId: 'credential',
      password: `hash:${PASSWORD}`,
    })
  })

  it('changes nothing when it is in place already', async () => {
    db.user.findFirst.mockResolvedValue(account())
    await ensureEnvSuperAdmin()
    expect(db.user.create).not.toHaveBeenCalled()
    expect(db.user.update).not.toHaveBeenCalled()
    expect(db.account.update).not.toHaveBeenCalled()
    expect(db.session.deleteMany).not.toHaveBeenCalled()
  })

  it('makes an account that exists a super admin', async () => {
    db.user.findFirst.mockResolvedValue(account({ isSuperAdmin: false }))
    await ensureEnvSuperAdmin()
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { isSuperAdmin: true },
    })
  })

  it('takes a password that changed and signs out the old one', async () => {
    db.user.findFirst.mockResolvedValue(
      account({ accounts: [{ id: 'a1', password: 'hash:before' }] })
    )
    await ensureEnvSuperAdmin()
    expect(db.account.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { password: `hash:${PASSWORD}` },
    })
    expect(db.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } })
  })

  it.each([
    ['a password that is too short', 'SUPERADMIN_PASSWORD', 'short'],
    ['something that is not an address', 'SUPERADMIN_EMAIL', 'boss'],
  ])('sets up nobody from %s, and says so', async (_case, name, value) => {
    vi.stubEnv(name, value)
    await ensureEnvSuperAdmin()
    expect(db.user.findFirst).not.toHaveBeenCalled()
    expect(log.error).toHaveBeenCalled()
  })

  it('never stops the app from starting, and never logs the password', async () => {
    db.user.findFirst.mockRejectedValue(new Error('no database'))
    await expect(ensureEnvSuperAdmin()).resolves.toBeUndefined()
    const logged = JSON.stringify([log.info, log.warn, log.error].map((fn) => fn.mock.calls))
    expect(logged).not.toContain(PASSWORD)
  })
})
