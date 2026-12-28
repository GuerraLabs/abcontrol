'use server'

import { z } from 'zod'
import { db } from '@/lib/db'
import { withSuperAdmin } from '@/lib/with-super-admin'

/** The custom roles one workshop has, for a super admin placing somebody in it. */
export async function getOrganizationRoles(organizationId: string) {
  return withSuperAdmin(() =>
    db.role.findMany({
      where: { organizationId: z.string().min(1).parse(organizationId) },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  )
}
