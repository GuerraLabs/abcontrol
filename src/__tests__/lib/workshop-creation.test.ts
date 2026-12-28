// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const findUnique = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ db: { user: { findUnique } } }))

import { mayCreateWorkshops } from '@/lib/workshop-creation'

const session = (organizationId?: string) => ({ user: { id: 'u1' }, session: { organizationId } })

beforeEach(() => findUnique.mockReset())

describe('who may create a company', () => {
  it('is a super admin', async () => {
    findUnique.mockResolvedValue({ isSuperAdmin: true })
    expect(await mayCreateWorkshops(session())).toBe(true)
  })

  it('is nobody else, nor an account that is gone', async () => {
    findUnique.mockResolvedValue({ isSuperAdmin: false })
    expect(await mayCreateWorkshops(session())).toBe(false)
    findUnique.mockResolvedValue(null)
    expect(await mayCreateWorkshops(session())).toBe(false)
  })
})
