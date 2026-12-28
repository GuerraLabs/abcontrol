'use client'

import { Loader2, UserPlus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { type FormEvent, useId, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { addUserToOrganization } from '../Actions/addUserToOrganization'
import { MembershipRoleField, membershipFrom } from './MembershipRoleField'
import { type PickedRecord, RecordPicker } from './RecordPicker'

/**
 * Puts an account in a workshop, from either end: a user's page knows who and
 * asks which workshop, a workshop's page knows where and asks who.
 */
export function AddMembershipDialog({
  user: fixedUser,
  organization: fixedOrganization,
  memberIds,
}: (
  | { user: PickedRecord; organization?: undefined }
  | { user?: undefined; organization: PickedRecord }
) & {
  /** The workshops this user is in already, or the users this workshop has. */
  memberIds: string[]
}) {
  const t = useTranslations('admin.membership')
  const tc = useTranslations('common.buttons')
  const router = useRouter()
  const fieldId = useId()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<PickedRecord | null>(null)
  const [role, setRole] = useState('')
  const [isPending, startTransition] = useTransition()

  const user = fixedUser ?? picked
  const organization = fixedOrganization ?? picked
  const picks = fixedUser ? 'organization' : 'user'

  const onOpenChange = (next: boolean) => {
    if (isPending) return
    setOpen(next)
    if (!next) {
      setPicked(null)
      setRole('')
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!user || !organization || !role) return
    startTransition(async () => {
      const result = await addUserToOrganization({
        userId: user.id,
        membership: membershipFrom(organization.id, role),
      }).catch(() => null)
      if (!result?.success) {
        toast.error(result?.error || t('failed'))
        return
      }
      toast.success(t('added', { name: user.name, organization: organization.name }))
      setOpen(false)
      setPicked(null)
      setRole('')
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <UserPlus className="size-4" />
          {t(fixedUser ? 'addToOrganization' : 'addMember')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>{t(fixedUser ? 'addToOrganization' : 'addMember')}</DialogTitle>
            <DialogDescription>
              {fixedUser
                ? t('addToOrganizationDescription', { name: fixedUser.name })
                : t('addMemberDescription', { organization: fixedOrganization.name })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-record`}>{t(picks)}</Label>
              <RecordPicker
                id={`${fieldId}-record`}
                kind={picks}
                value={picked}
                memberIds={memberIds}
                disabled={isPending}
                onChange={(record) => {
                  setPicked(record)
                  // Another workshop has other roles.
                  if (picks === 'organization') setRole('')
                }}
              />
            </div>
            {organization && (
              <MembershipRoleField
                id={`${fieldId}-role`}
                organizationId={organization.id}
                value={role}
                onChange={setRole}
                disabled={isPending}
              />
            )}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {tc('cancel')}
            </Button>
            <Button type="submit" disabled={isPending || !user || !organization || !role}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {t('add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
