'use client'

import { Loader2, type LucideIcon, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { type FormEvent, useState } from 'react'
import { useConfirm } from '@/components/confirm-dialog'
import { useGlassModal } from '@/components/glass-modal'
import { ListEmpty } from '@/components/list-empty'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { CATALOG_NAME_MAX_LENGTH } from '@/features/inventory/Schema/partCatalogSchema'

export interface CatalogRights {
  create: boolean
  update: boolean
  delete: boolean
}

type FieldKey = 'phone' | 'email' | 'notes' | 'description'

interface CatalogRow {
  id: string
  name: string
  /** How many parts in stock name it. */
  parts: number
  values: Partial<Record<FieldKey, string>>
}

interface CatalogField {
  key: FieldKey
  type: 'tel' | 'email' | 'multiline'
  maxLength: number
}

interface CatalogListProps {
  /** Where the page's words are: both lists have the same keys. */
  namespace: 'inventory.suppliers' | 'inventory.stockLocations'
  icon: LucideIcon
  rows: CatalogRow[]
  /** The columns beside the name, and the fields of the form. */
  fields: CatalogField[]
  rights: CatalogRights
  save: (
    input: { id?: string; name: string } & Partial<Record<FieldKey, string>>
  ) => Promise<{ success: boolean; error?: string }>
  remove: (id: string) => Promise<{ success: boolean; error?: string }>
}

/**
 * The page of a list parts choose from: the workshop's suppliers, or the
 * places it keeps parts. Search, add, edit and delete, each offered only to
 * somebody whose role allows it.
 */
export function CatalogList({
  namespace,
  icon,
  rows,
  fields,
  rights,
  save,
  remove,
}: CatalogListProps) {
  const t = useTranslations(namespace)
  const tc = useTranslations('inventory.catalog')
  const router = useRouter()
  const modal = useGlassModal()
  const confirm = useConfirm()
  const [search, setSearch] = useState('')
  /** The row being edited, 'new' for one being added, or null while closed. */
  const [editing, setEditing] = useState<CatalogRow | 'new' | null>(null)

  const wanted = search.trim().toLowerCase()
  const shown = wanted
    ? rows.filter((row) =>
        [row.name, ...Object.values(row.values)].some((text) =>
          text?.toLowerCase().includes(wanted)
        )
      )
    : rows

  const handleDelete = async (row: CatalogRow) => {
    const ok = await confirm({
      title: t('deleteTitle'),
      description: t('deleteDescription', { name: row.name }),
      confirmLabel: tc('delete'),
      icon: Trash2,
      destructive: true,
    })
    if (!ok) return
    const result = await remove(row.id).catch(() => null)
    if (result?.success) router.refresh()
    else modal.open('error', tc('error'), result?.error || tc('deleteFailed'))
  }

  const addButton = rights.create ? (
    <Button size="sm" onClick={() => setEditing('new')}>
      <Plus className="mr-1 h-3.5 w-3.5" />
      {t('add')}
    </Button>
  ) : undefined

  const rowButtons = (row: CatalogRow) => (
    <div className="flex justify-end gap-1">
      {rights.update && (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => setEditing(row)}
          aria-label={tc('editNamed', { name: row.name })}
          title={tc('edit')}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {rights.delete && (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
          onClick={() => handleDelete(row)}
          aria-label={tc('deleteNamed', { name: row.name })}
          title={tc('delete')}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-9"
          />
        </div>
        {addButton}
      </div>

      {rows.length === 0 ? (
        <ListEmpty icon={icon} title={t('empty')} hint={t('emptyHint')} action={addButton} />
      ) : shown.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {tc('noMatch')}
        </p>
      ) : (
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border">
          <Table containerClassName="min-h-0 flex-1">
            <TableHeader sticky>
              <TableRow>
                <TableHead>{tc('name')}</TableHead>
                {fields.map((field) => (
                  <TableHead key={field.key} className="hidden md:table-cell">
                    {tc(field.key)}
                  </TableHead>
                ))}
                <TableHead className="text-right">{tc('parts')}</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium whitespace-normal break-words">
                    {row.name}
                  </TableCell>
                  {fields.map((field) => (
                    <TableCell
                      key={field.key}
                      className="hidden max-w-64 truncate text-muted-foreground md:table-cell"
                      title={row.values[field.key]}
                    >
                      {row.values[field.key] || '-'}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{row.parts}</TableCell>
                  <TableCell>{rowButtons(row)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <CatalogDialog
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        row={editing}
        title={editing === 'new' ? t('add') : t('edit')}
        description={t('formHint')}
        namePlaceholder={t('namePlaceholder')}
        fields={fields}
        save={save}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          router.refresh()
        }}
      />
    </div>
  )
}

function CatalogDialog({
  row,
  title,
  description,
  namePlaceholder,
  fields,
  save,
  onClose,
  onSaved,
}: {
  row: CatalogRow | 'new' | null
  title: string
  description: string
  namePlaceholder: string
  fields: CatalogField[]
  save: CatalogListProps['save']
  onClose: () => void
  onSaved: () => void
}) {
  const tc = useTranslations('inventory.catalog')
  const modal = useGlassModal()
  const [saving, setSaving] = useState(false)
  const current = row === 'new' ? null : row

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    const form = new FormData(e.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    setSaving(true)
    const result = await save({
      ...(current ? { id: current.id } : {}),
      name: text('name'),
      ...Object.fromEntries(fields.map(({ key }) => [key, text(key)])),
    }).catch(() => null)
    setSaving(false)
    if (result?.success) onSaved()
    else modal.open('error', tc('error'), result?.error || tc('saveFailed'))
  }

  return (
    <Dialog
      open={row !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="catalog-name">{tc('nameRequired')}</Label>
              <Input
                id="catalog-name"
                name="name"
                defaultValue={current?.name ?? ''}
                placeholder={namePlaceholder}
                maxLength={CATALOG_NAME_MAX_LENGTH}
                required
              />
            </div>
            {fields.map((field) => (
              <div key={field.key} className="space-y-2">
                <Label htmlFor={`catalog-${field.key}`}>{tc(field.key)}</Label>
                {field.type === 'multiline' ? (
                  <Textarea
                    id={`catalog-${field.key}`}
                    name={field.key}
                    rows={3}
                    maxLength={field.maxLength}
                    defaultValue={current?.values[field.key] ?? ''}
                  />
                ) : (
                  <Input
                    id={`catalog-${field.key}`}
                    name={field.key}
                    type={field.type}
                    maxLength={field.maxLength}
                    defaultValue={current?.values[field.key] ?? ''}
                  />
                )}
              </div>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {tc('cancel')}
            </Button>
            <Button data-save-shortcut type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {tc('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
