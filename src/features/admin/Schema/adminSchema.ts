import { z } from 'zod'
import { checkPassword } from '@/lib/password-rules'

export const userIdSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
})

export const confirmedUserSchema = userIdSchema.extend({
  /** The address the admin typed to confirm. */
  confirmEmail: z.string().min(1).max(320),
})

export const deleteOrganizationSchema = z.object({
  organizationId: z.string().min(1, 'Organization ID is required'),
})

export const userSortFields = ['name', 'email', 'createdAt', 'lastSeen', 'isSuperAdmin'] as const
export type UserSortField = (typeof userSortFields)[number]

export const adminSearchSchema = z.object({
  search: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  sortBy: z.enum(userSortFields).default('lastSeen'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

export type DeleteOrganizationInput = z.infer<typeof deleteOrganizationSchema>
export type AdminSearchInput = z.infer<typeof adminSearchSchema>

/**
 * The place somebody is given in a workshop. The same two standings an
 * invitation can hand out: a workshop's owner is whoever opened it. A custom
 * role is that workshop's own and only means anything on a plain member.
 */
export const membershipSchema = z
  .object({
    organizationId: z.string().min(1),
    role: z.enum(['admin', 'member']),
    roleId: z.string().min(1).optional(),
  })
  .refine((m) => !m.roleId || m.role === 'member', { path: ['roleId'] })

export const createPlatformUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().max(254).email(),
  /** What they sign in with the first time; Better Auth's own limits. */
  password: z.string().refine((value) => checkPassword(value).status === 'ok'),
  /** Where they start; an account can also be made without a workshop. */
  membership: membershipSchema.optional(),
})

export const addUserToOrganizationSchema = userIdSchema.extend({ membership: membershipSchema })

export type MembershipInput = z.infer<typeof membershipSchema>
export type CreatePlatformUserInput = z.input<typeof createPlatformUserSchema>
export type AddUserToOrganizationInput = z.infer<typeof addUserToOrganizationSchema>
