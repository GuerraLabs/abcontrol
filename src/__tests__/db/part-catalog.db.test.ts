/**
 * Suppliers, stock locations and the markup catalogue, on a real PostgreSQL
 * (`npm run test:db` with E2E_DATABASE_URL set).
 *
 * Parts are priced from the catalogue by SQL that has to pick the same rule as
 * the form does, renaming a supplier has to reach its parts and its markups,
 * and a restore has to bring all of it back, also from a file taken before
 * any of it was kept in lists.
 *
 * It makes one person and two workshops of its own and removes them again.
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const url = process.env.E2E_DATABASE_URL ?? ''
const databaseName = url.split('/').pop()?.split('?')[0]?.toLowerCase() ?? ''
if (url && !/test|e2e/.test(databaseName)) {
  throw new Error(
    `Refusing to use database "${databaseName}": its name must say test or e2e, like the rest of this suite.`
  )
}
process.env.DATABASE_URL = url
const dataRoot = mkdtempSync(path.join(process.env.TMPDIR || tmpdir(), 'part-catalog-'))
process.env.DATA_ROOT = dataRoot

const session = vi.hoisted(() => ({
  userId: '',
  organizationId: '',
  role: 'owner',
  permissions: [] as { action: string; subject: string }[],
}))
vi.mock('@/lib/cached-session', () => ({
  getCachedSession: async () => ({ user: { id: session.userId }, session: {} }),
  getCachedMembership: async () => ({
    organizationId: session.organizationId,
    role: session.role,
    customRole: { isAdmin: false, permissions: session.permissions },
  }),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
}))
vi.mock('@/features/inventory/Lib/onInventoryChanged', () => ({ onInventoryChanged: vi.fn() }))

const stamp = randomUUID().slice(0, 8)
let db: typeof import('@/lib/db')['db']
let markups: typeof import('@/features/inventory/Actions/partMarkupActions')
let suppliers: typeof import('@/features/inventory/Actions/supplierActions')
let inventory: typeof import('@/features/inventory/Actions/inventoryActions')
let importCore: typeof import('@/lib/backup/import')
let buildData: typeof import('@/lib/backup/build-data')
let organizationId = ''
let otherId = ''
let userId = ''

const part = (name: string, data: Record<string, unknown> = {}, org = organizationId) =>
  db.inventoryPart.create({
    data: { name, unitCost: 100, sellPrice: 0, ...data, userId, organizationId: org },
  })
const prices = async (org = organizationId) =>
  Object.fromEntries(
    (await db.inventoryPart.findMany({ where: { organizationId: org } })).map((p) => [
      p.name,
      p.sellPrice,
    ])
  )
const RULES = [
  { supplier: '', category: '', percent: 10 },
  { supplier: '', category: 'Brakes', percent: 20 },
  { supplier: 'Bosch', category: '', percent: 30 },
  { supplier: 'Bosch', category: 'Brakes', percent: 40 },
]

beforeAll(async () => {
  ;({ db } = await import('@/lib/db'))
  markups = await import('@/features/inventory/Actions/partMarkupActions')
  suppliers = await import('@/features/inventory/Actions/supplierActions')
  inventory = await import('@/features/inventory/Actions/inventoryActions')
  importCore = await import('@/lib/backup/import')
  buildData = await import('@/lib/backup/build-data')
  userId = (
    await db.user.create({
      data: { name: `Catalog ${stamp}`, email: `catalog-${stamp}@example.com` },
    })
  ).id
  organizationId = (await db.organization.create({ data: { name: `Catalog ${stamp}` } })).id
  otherId = (await db.organization.create({ data: { name: `Other ${stamp}` } })).id
  await db.organizationMember.create({ data: { userId, organizationId, role: 'owner' } })
})

afterAll(async () => {
  await db.organization.deleteMany({ where: { id: { in: [organizationId, otherId] } } })
  await db.user.deleteMany({ where: { id: userId } })
  await db.$disconnect()
})

beforeEach(async () => {
  Object.assign(session, { userId, organizationId, role: 'owner', permissions: [] })
  const where = { organizationId: { in: [organizationId, otherId] } }
  await db.inventoryPart.deleteMany({ where })
  await db.supplier.deleteMany({ where })
  await db.stockLocation.deleteMany({ where })
  await db.partMarkup.deleteMany({ where })
  await db.appSetting.deleteMany({ where })
})

describe('the markup catalogue', () => {
  it('prices every part at its most specific rule, and only in this workshop', async () => {
    await part('both', { supplier: 'bosch', category: 'Brakes' })
    await part('supplier', { supplier: 'Bosch', category: 'Filters' })
    await part('category', { supplier: 'Denso', category: 'brakes' })
    await part('neither')
    await part('priced', { sellPrice: 7 })
    await part('theirs', {}, otherId)

    const saved = await markups.savePartMarkups({
      rules: RULES,
      apply: true,
      overrideExisting: false,
    })
    expect(saved).toMatchObject({ success: true, data: { updated: 4 } })
    expect(await prices()).toEqual({
      both: 140,
      supplier: 130,
      category: 120,
      neither: 110,
      priced: 7,
    })
    expect(await prices(otherId)).toEqual({ theirs: 0 })

    await markups.savePartMarkups({ rules: RULES, apply: true, overrideExisting: true })
    expect((await prices()).priced).toBe(110)
  })

  it('keeps the rules without repricing, and refuses a pair twice', async () => {
    await part('neither')
    await markups.savePartMarkups({ rules: RULES, apply: false, overrideExisting: false })
    expect(await prices()).toEqual({ neither: 0 })

    const twice = await markups.savePartMarkups({
      rules: [RULES[2], { ...RULES[2], supplier: 'BOSCH' }],
      apply: false,
      overrideExisting: false,
    })
    expect(twice.success).toBe(false)
    expect(await db.partMarkup.count({ where: { organizationId } })).toBe(4)
  })
})

describe('suppliers', () => {
  it('carry a new name to their parts and markups', async () => {
    const created = await suppliers.createSupplier({ name: 'Bosch' })
    await part('pads', { supplier: 'Bosch' })
    await markups.savePartMarkups({ rules: RULES, apply: false, overrideExisting: false })
    await suppliers.updateSupplier({ id: created.data?.id, name: 'Bosch GT', phone: '555' })
    expect(await db.inventoryPart.findFirst({ where: { organizationId } })).toMatchObject({
      supplier: 'Bosch GT',
      supplierPhone: '555',
    })
    expect(await db.partMarkup.count({ where: { organizationId, supplier: 'Bosch GT' } })).toBe(2)
  })

  it('cannot be added twice, deleted while in use, or touched from another workshop', async () => {
    const created = await suppliers.createSupplier({ name: 'Bosch' })
    expect((await suppliers.createSupplier({ name: 'BOSCH' })).success).toBe(false)
    const pads = await part('pads', { supplier: 'Bosch' })
    const id = created.data?.id ?? ''
    expect((await suppliers.deleteSupplier(id)).success).toBe(false)

    session.organizationId = otherId
    expect((await suppliers.updateSupplier({ id, name: 'Mine' })).success).toBe(false)
    expect((await suppliers.deleteSupplier(id)).success).toBe(false)

    session.organizationId = organizationId
    await db.inventoryPart.delete({ where: { id: pads.id } })
    expect((await suppliers.deleteSupplier(id)).success).toBe(true)
  })

  it('are only added from a part by somebody whose role may add them', async () => {
    session.role = 'member'
    session.permissions = [
      { action: 'create', subject: 'inventory' },
      { action: 'read', subject: 'inventory' },
    ]
    const add = () => inventory.createInventoryPart({ name: 'Pads', supplier: 'Valeo' })
    expect(await add()).toMatchObject({ success: false, error: 'notListed' })
    expect((await suppliers.getSuppliers()).success).toBe(false)
    expect((await suppliers.createSupplier({ name: 'Valeo' })).success).toBe(false)
    expect(await db.supplier.count({ where: { organizationId } })).toBe(0)

    session.permissions.push({ action: 'create', subject: 'suppliers' })
    expect((await add()).success).toBe(true)
    expect(await db.supplier.count({ where: { organizationId, name: 'Valeo' } })).toBe(1)
  })
})

describe('a restore', () => {
  async function exportInventory(edit?: (data: Record<string, unknown>) => void) {
    const chunks: string[] = []
    const out = new PassThrough()
    out.on('data', (chunk: Buffer | string) => chunks.push(chunk.toString()))
    const options = { ...buildData.DEFAULT_OPTIONS }
    for (const key of Object.keys(options) as (keyof typeof options)[]) {
      options[key] = key === 'inventory' || key === 'settings'
    }
    await buildData.writeBackupData(organizationId, { ...options, includeSecrets: true }, out)
    out.end()
    const file = JSON.parse(chunks.join('')) as { data: Record<string, unknown> }
    edit?.(file.data)
    const dir = mkdtempSync(path.join(dataRoot, 'backup-'))
    const dataFile = path.join(dir, 'data.json')
    writeFileSync(dataFile, JSON.stringify(file))
    const filesDir = path.join(dir, 'files')
    mkdirSync(filesDir, { recursive: true })
    return { dataFile, filesDir }
  }
  const lists = async () => ({
    suppliers: await db.supplier.findMany({
      where: { organizationId },
      select: { name: true, phone: true },
    }),
    locations: await db.stockLocation.findMany({
      where: { organizationId },
      select: { name: true },
    }),
    markups: await db.partMarkup.findMany({
      where: { organizationId },
      select: { supplier: true, category: true, percent: true },
      orderBy: { percent: 'asc' },
    }),
  })

  it('brings suppliers, locations and markups back', async () => {
    await db.supplier.create({ data: { name: 'Bosch', phone: '555', organizationId } })
    await db.stockLocation.create({ data: { name: 'Shelf A', organizationId } })
    await markups.savePartMarkups({ rules: RULES, apply: false, overrideExisting: false })
    const before = await lists()
    const backup = await exportInventory()
    await db.supplier.updateMany({ where: { organizationId }, data: { name: 'Changed' } })
    await db.partMarkup.deleteMany({ where: { organizationId } })

    await importCore.restoreFromDisk({ organizationId, userId }, backup)
    expect(await lists()).toEqual(before)
  })

  it('builds the lists and the markup from a file taken before there were any', async () => {
    await part('pads', { supplier: 'Bosch', location: 'Shelf A' })
    await part('disc', { supplier: 'bosch', location: null })
    const backup = await exportInventory((data) => {
      data.suppliers = undefined
      data.stockLocations = undefined
      data.partMarkups = undefined
      data.settings = [{ key: 'inventory.markupMultiplier', value: '1.3' }]
    })
    await importCore.restoreFromDisk({ organizationId, userId }, backup)
    const after = await lists()
    expect(after.suppliers).toHaveLength(1)
    expect(after.locations).toEqual([{ name: 'Shelf A' }])
    expect(after.markups).toEqual([{ supplier: '', category: '', percent: 30 }])
  })
})
