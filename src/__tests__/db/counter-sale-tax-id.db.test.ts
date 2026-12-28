/**
 * A sale over the counter made out to a NIT, on a real PostgreSQL (`npm run
 * test:db` with E2E_DATABASE_URL set).
 *
 * The NIT stands where the customer would: on the job, in the work order and
 * billing lists, where it is found by searching, and until the job gets a
 * vehicle, whose customer takes over.
 *
 * It makes one person and one workshop of its own and removes them again.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const url = process.env.E2E_DATABASE_URL ?? ''
const databaseName = url.split('/').pop()?.split('?')[0]?.toLowerCase() ?? ''
if (url && !/test|e2e/.test(databaseName)) {
  throw new Error(
    `Refusing to use database "${databaseName}": its name must say test or e2e, like the rest of this suite.`
  )
}
process.env.DATABASE_URL = url

const session = vi.hoisted(() => ({ userId: '', organizationId: '' }))
vi.mock('@/lib/cached-session', () => ({
  getCachedSession: async () => ({ user: { id: session.userId }, session: {} }),
  getCachedMembership: async () => ({ organizationId: session.organizationId, role: 'owner' }),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))

const stamp = randomUUID().slice(0, 8)
let db: typeof import('@/lib/db')['db']
let sales: typeof import('@/features/vehicles/Actions/createDraftServiceRecord')

beforeAll(async () => {
  ;({ db } = await import('@/lib/db'))
  sales = await import('@/features/vehicles/Actions/createDraftServiceRecord')
  const user = await db.user.create({
    data: { name: `Sale ${stamp}`, email: `sale-${stamp}@example.com` },
  })
  const organization = await db.organization.create({ data: { name: `Sale ${stamp}` } })
  Object.assign(session, { userId: user.id, organizationId: organization.id })
  await db.organizationMember.create({
    data: { userId: user.id, organizationId: organization.id, role: 'owner' },
  })
})

afterAll(async () => {
  await db.organization.deleteMany({ where: { id: session.organizationId } })
  await db.user.deleteMany({ where: { id: session.userId } })
  await db.$disconnect()
})

describe('a sale made out to a NIT', () => {
  it.each([
    ['C/F', 'CF'],
    ['consumidor final', 'CF'],
    ['576937-k', '576937K'],
  ])('keeps %j as %s, with no customer and no vehicle', async (typed, stored) => {
    const result = await sales.createCounterSaleForTaxId(typed)
    expect(result.success).toBe(true)
    const saved = await db.serviceRecord.findUniqueOrThrow({ where: { id: result.data?.id } })
    expect(saved).toMatchObject({ buyerTaxId: stored, customerId: null, vehicleId: null })
  })

  it('creates nothing for something that is not a NIT', async () => {
    const where = { organizationId: session.organizationId }
    const before = await db.serviceRecord.count({ where })
    expect((await sales.createCounterSaleForTaxId('Juan')).success).toBe(false)
    expect(await db.serviceRecord.count({ where })).toBe(before)
  })

  it('is found by its NIT in the work order list', async () => {
    const { workOrderListSelect, workOrderListWhere } = await import(
      '@/features/vehicles/Lib/workOrderList.server'
    )
    const { where } = await workOrderListWhere(session.organizationId, { search: '576937K' })
    const rows = await db.serviceRecord.findMany({ where, select: workOrderListSelect })
    expect(rows.map((row) => row.buyerTaxId)).toEqual(['576937K'])
  })
})
