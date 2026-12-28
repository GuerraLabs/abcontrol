'use client'

import { useQuery } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getOrganizationRoles } from '../Actions/getOrganizationRoles'
import type { MembershipInput } from '../Schema/adminSchema'

/** `admin`, `member`, or `role:<id>` for one of the workshop's own roles. */
export type RoleChoice = string

const CUSTOM = 'role:'

export function membershipFrom(organizationId: string, choice: RoleChoice): MembershipInput {
  if (choice.startsWith(CUSTOM)) {
    return { organizationId, role: 'member', roleId: choice.slice(CUSTOM.length) }
  }
  return { organizationId, role: choice === 'admin' ? 'admin' : 'member' }
}

/**
 * What somebody becomes in the workshop that was picked: admin, one of the
 * roles that workshop made itself, or a member with none. Nothing is chosen
 * beforehand, because each of the easy defaults is wrong for somebody.
 */
export function MembershipRoleField({
  id,
  organizationId,
  value,
  onChange,
  disabled,
}: {
  id: string
  organizationId: string
  value: RoleChoice
  onChange: (choice: RoleChoice) => void
  disabled?: boolean
}) {
  const t = useTranslations('admin.membership')
  const { data: roles, isError } = useQuery({
    queryKey: ['admin-organization-roles', organizationId],
    queryFn: async () => {
      const result = await getOrganizationRoles(organizationId)
      if (!result.success || !result.data) throw new Error(result.error)
      return result.data
    },
    staleTime: 0,
  })

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t('role')}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={t('chooseRole')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="admin">{t('roleAdmin')}</SelectItem>
          {roles?.map((role) => (
            <SelectItem key={role.id} value={`${CUSTOM}${role.id}`}>
              {role.name}
            </SelectItem>
          ))}
          <SelectItem value="member">{t('roleMember')}</SelectItem>
        </SelectContent>
      </Select>
      {value === 'member' && <p className="text-xs text-muted-foreground">{t('roleMemberHint')}</p>}
      {isError && <p className="text-xs text-destructive">{t('rolesFailed')}</p>}
    </div>
  )
}
