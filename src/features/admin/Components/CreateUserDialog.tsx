'use client'

import { Copy, Loader2, RefreshCw, UserPlus, X } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/lib/password-rules'
import { createPlatformUser } from '../Actions/createPlatformUser'
import { generatePassword } from '../Lib/generatePassword'
import { createPlatformUserSchema } from '../Schema/adminSchema'
import { MembershipRoleField, membershipFrom } from './MembershipRoleField'
import { type PickedRecord, RecordPicker } from './RecordPicker'

const EMPTY = { name: '', email: '', password: '' }

/**
 * Makes an account for somebody, with a first password the admin hands over.
 * The password is in plain sight on purpose: it is not the admin's own, and
 * once the account is made nobody can look it up again.
 */
export function CreateUserDialog() {
  const t = useTranslations('admin.createUser')
  const tc = useTranslations('common.buttons')
  const router = useRouter()
  const fieldId = useId()
  const [open, setOpen] = useState(false)
  const [fields, setFields] = useState(EMPTY)
  const [organization, setOrganization] = useState<PickedRecord | null>(null)
  const [role, setRole] = useState('')
  const [showErrors, setShowErrors] = useState(false)
  const [isPending, startTransition] = useTransition()

  const set = (field: keyof typeof EMPTY) => (value: string) =>
    setFields((current) => ({ ...current, [field]: value }))

  const pickOrganization = (record: PickedRecord | null) => {
    setOrganization(record)
    // Another workshop has other roles.
    setRole('')
  }

  // The same rules the server applies, said beside the field they are about.
  const { shape } = createPlatformUserSchema
  const errors = {
    name: shape.name.safeParse(fields.name).success ? null : t('nameInvalid'),
    email: shape.email.safeParse(fields.email).success ? null : t('emailInvalid'),
    password: shape.password.safeParse(fields.password).success
      ? null
      : t('passwordInvalid', { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH }),
    role: !organization || role ? null : t('roleRequired'),
  }

  const onOpenChange = (next: boolean) => {
    if (isPending) return
    setOpen(next)
    if (!next) {
      setFields(EMPTY)
      pickOrganization(null)
      setShowErrors(false)
    }
  }

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(fields.password)
      toast.success(t('passwordCopied'))
    } catch {
      toast.error(t('copyFailed'))
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setShowErrors(true)
    if (Object.values(errors).some(Boolean)) return
    startTransition(async () => {
      const result = await createPlatformUser({
        ...fields,
        membership: organization ? membershipFrom(organization.id, role) : undefined,
      }).catch(() => null)
      if (!result?.success || !result.data) {
        // The dialog stays open with everything that was typed.
        toast.error(result?.error || t('failed'))
        return
      }
      toast.success(t('created', { name: result.data.name }))
      router.push(`/admin/users/${result.data.id}`)
    })
  }

  const errorText = (field: keyof typeof errors) =>
    showErrors && errors[field] ? (
      <p id={`${fieldId}-${field}-error`} className="text-xs text-destructive">
        {errors[field]}
      </p>
    ) : null

  const invalid = (field: keyof typeof errors) =>
    showErrors && errors[field]
      ? { 'aria-invalid': true, 'aria-describedby': `${fieldId}-${field}-error` }
      : {}

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-9">
          <UserPlus className="size-4" />
          {t('title')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {/* noValidate: the browser's own bubble speaks the browser's language. */}
        <form onSubmit={submit} noValidate autoComplete="off" className="contents">
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-name`}>{t('name')}</Label>
              <Input
                id={`${fieldId}-name`}
                value={fields.name}
                maxLength={120}
                autoComplete="off"
                disabled={isPending}
                onChange={(e) => set('name')(e.target.value)}
                {...invalid('name')}
              />
              {errorText('name')}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-email`}>{t('email')}</Label>
              <Input
                id={`${fieldId}-email`}
                type="email"
                value={fields.email}
                autoComplete="off"
                disabled={isPending}
                onChange={(e) => set('email')(e.target.value)}
                {...invalid('email')}
              />
              {errorText('email')}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-password`}>{t('password')}</Label>
              <div className="flex gap-2">
                <Input
                  id={`${fieldId}-password`}
                  value={fields.password}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={isPending}
                  className="font-mono"
                  onChange={(e) => set('password')(e.target.value)}
                  {...invalid('password')}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  disabled={isPending}
                  aria-label={t('generatePassword')}
                  title={t('generatePassword')}
                  onClick={() => set('password')(generatePassword())}
                >
                  <RefreshCw className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  disabled={isPending || !fields.password}
                  aria-label={t('copyPassword')}
                  title={t('copyPassword')}
                  onClick={copyPassword}
                >
                  <Copy className="size-4" />
                </Button>
              </div>
              {errorText('password') ?? (
                <p className="text-xs text-muted-foreground">{t('passwordHint')}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-organization`}>{t('organization')}</Label>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <RecordPicker
                    id={`${fieldId}-organization`}
                    kind="organization"
                    value={organization}
                    disabled={isPending}
                    onChange={pickOrganization}
                  />
                </div>
                {organization && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    disabled={isPending}
                    aria-label={t('clearOrganization')}
                    title={t('clearOrganization')}
                    onClick={() => pickOrganization(null)}
                  >
                    <X className="size-4" />
                  </Button>
                )}
              </div>
              {!organization && (
                <p className="text-xs text-muted-foreground">{t('organizationHint')}</p>
              )}
            </div>
            {organization && (
              <div className="space-y-2">
                <MembershipRoleField
                  id={`${fieldId}-role`}
                  organizationId={organization.id}
                  value={role}
                  onChange={setRole}
                  disabled={isPending}
                />
                {errorText('role')}
              </div>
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
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {t('title')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
