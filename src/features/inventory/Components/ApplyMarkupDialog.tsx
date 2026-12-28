'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Plus, Trash2 } from 'lucide-react'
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
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Switch } from '@/components/ui/switch'
import { useGlassModal } from '@/components/glass-modal'
import { savePartMarkups } from '@/features/inventory/Actions/partMarkupActions'
import { usePartCategoryLabel } from '@/features/inventory/Components/usePartCategoryLabel'
import { usePartFormOptions } from '@/features/inventory/Components/usePartFormOptions'
import {
  duplicateMarkupRules,
  MAX_MARKUP_RULES,
  type PartMarkupRule,
} from '@/features/inventory/Lib/partMarkups'

/** Stands for every supplier or category in the dropdowns; a rule keeps it as ''. */
const ALL = '__all__'

interface ApplyMarkupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The percentage a workshop with no markups yet starts from: 30 for cost + 30%. */
  initialPercent: number
  /** Called once the catalogue is saved, with the parts priced by it or not. */
  onSaved: () => void
}

/**
 * The markup catalogue: a percentage over cost per supplier and category,
 * either of which can be all of them. It fills in the sell price of new parts,
 * and prices the parts in stock when asked to.
 */
export function ApplyMarkupDialog({
  open,
  onOpenChange,
  initialPercent,
  onSaved,
}: ApplyMarkupDialogProps) {
  const t = useTranslations('inventory')
  const options = usePartFormOptions(open)
  // Held here rather than in the form: while a save is going the dialog cannot
  // be dismissed, so it cannot be reopened to start a second one over it.
  const [saving, setSaving] = useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] sm:max-w-3xl" showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle>{t('markup.title')}</DialogTitle>
          <DialogDescription>{t('markup.intro')}</DialogDescription>
        </DialogHeader>
        {options.loaded ? (
          <MarkupCatalogForm
            suppliers={options.suppliers}
            categories={options.categories}
            markups={options.markups}
            initialPercent={initialPercent}
            saving={saving}
            onSavingChange={setSaving}
            onCancel={() => onOpenChange(false)}
            onSaved={() => {
              onSaved()
              onOpenChange(false)
            }}
          />
        ) : (
          <DialogBody className="flex justify-center py-10 text-sm text-muted-foreground">
            {options.failed ? (
              t('markup.loadFailed')
            ) : (
              <Loader2 className="h-5 w-5 animate-spin" aria-label={t('markup.loading')} />
            )}
          </DialogBody>
        )}
      </DialogContent>
    </Dialog>
  )
}

interface Row {
  key: number
  supplier: string
  category: string
  percent: string
}

function readPercent(text: string): number | null {
  const percent = text.trim() === '' ? Number.NaN : Number(text)
  return Number.isFinite(percent) && percent > -100 && percent <= 100_000 ? percent : null
}

function MarkupCatalogForm({
  suppliers,
  categories,
  markups,
  initialPercent,
  saving,
  onSavingChange,
  onCancel,
  onSaved,
}: {
  suppliers: string[]
  categories: string[]
  markups: PartMarkupRule[]
  initialPercent: number
  saving: boolean
  onSavingChange: (saving: boolean) => void
  onCancel: () => void
  onSaved: () => void
}) {
  const t = useTranslations('inventory')
  const modal = useGlassModal()
  const categoryLabel = usePartCategoryLabel()
  const [rows, setRows] = useState<Row[]>(() =>
    (markups.length > 0 ? markups : [{ supplier: '', category: '', percent: initialPercent }]).map(
      (rule, key) => ({ ...rule, key, percent: String(rule.percent) })
    )
  )
  const [nextKey, setNextKey] = useState(rows.length)
  const [overrideExisting, setOverrideExisting] = useState(false)

  const duplicates = duplicateMarkupRules(rows)
  const invalid = rows.some((row) => readPercent(row.percent) === null)
  const blocked = saving || invalid || duplicates.size > 0

  const change = (key: number, values: Partial<Row>) =>
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...values } : row)))

  // A name a rule still uses stays on offer after it is gone from the list.
  const withCurrent = (names: string[], current: string) =>
    current && !names.includes(current) ? [current, ...names] : names

  const save = async (apply: boolean) => {
    if (blocked) return
    onSavingChange(true)
    try {
      const result = await savePartMarkups({
        rules: rows.map(({ supplier, category, percent }) => ({
          supplier,
          category,
          percent: readPercent(percent) ?? 0,
        })),
        apply,
        overrideExisting,
      })
      if (!result.success) {
        modal.open('error', t('errors.error'), result.error || t('errors.applyFailed'))
        return
      }
      onSaved()
    } catch {
      modal.open('error', t('errors.error'), t('errors.applyFailed'))
    } finally {
      onSavingChange(false)
    }
  }

  return (
    <>
      <DialogBody className="space-y-5">
        <div className="space-y-3">
          <div
            className="hidden gap-2 text-xs font-medium text-muted-foreground sm:grid sm:grid-cols-[1fr_1fr_7rem_2.25rem]"
            aria-hidden="true"
          >
            <span>{t('form.supplier')}</span>
            <span>{t('form.category')}</span>
            <span>{t('markup.percentLabel')}</span>
          </div>
          <ul className="space-y-3 sm:space-y-2">
            {rows.map((row, index) => {
              const duplicate = duplicates.has(index)
              const badPercent = readPercent(row.percent) === null
              const errorId = `markup-error-${row.key}`
              return (
                <li key={row.key} className="space-y-1">
                  <div className="grid grid-cols-[1fr_2.25rem] items-center gap-2 rounded-md border p-2 sm:grid-cols-[1fr_1fr_7rem_2.25rem] sm:rounded-none sm:border-0 sm:p-0">
                    <SearchableSelect
                      className="col-span-2 sm:col-span-1"
                      aria-label={t('form.supplier')}
                      aria-invalid={duplicate}
                      aria-describedby={duplicate ? errorId : undefined}
                      value={row.supplier || ALL}
                      onValueChange={(v) => change(row.key, { supplier: v === ALL ? '' : v })}
                      options={[
                        { value: ALL, label: t('markup.allSuppliers') },
                        ...withCurrent(suppliers, row.supplier).map((name) => ({
                          value: name,
                          label: name,
                        })),
                      ]}
                    />
                    <SearchableSelect
                      className="col-span-2 sm:col-span-1"
                      aria-label={t('form.category')}
                      aria-invalid={duplicate}
                      aria-describedby={duplicate ? errorId : undefined}
                      value={row.category || ALL}
                      onValueChange={(v) => change(row.key, { category: v === ALL ? '' : v })}
                      options={[
                        { value: ALL, label: t('markup.allCategories') },
                        ...withCurrent(categories, row.category).map((name) => ({
                          value: name,
                          label: categoryLabel(name),
                          keywords: name,
                        })),
                      ]}
                    />
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="-99.99"
                        step="any"
                        value={row.percent}
                        onChange={(e) => change(row.key, { percent: e.target.value })}
                        aria-label={t('markup.percentLabel')}
                        aria-invalid={badPercent}
                        aria-describedby={badPercent ? errorId : undefined}
                      />
                      <span className="text-sm text-muted-foreground" aria-hidden="true">
                        %
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground"
                      onClick={() => setRows((all) => all.filter(({ key }) => key !== row.key))}
                      aria-label={t('markup.removeRule')}
                      title={t('markup.removeRule')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {(duplicate || badPercent) && (
                    <p id={errorId} className="text-xs text-destructive">
                      {duplicate ? t('markup.duplicate') : t('markup.percentInvalid')}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
          {rows.length === 0 && (
            <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
              {t('markup.noRules')}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rows.length >= MAX_MARKUP_RULES}
            onClick={() => {
              setRows((all) => [...all, { key: nextKey, supplier: '', category: '', percent: '' }])
              setNextKey(nextKey + 1)
            }}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {t('markup.addRule')}
          </Button>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2">
            <Switch checked={overrideExisting} onCheckedChange={setOverrideExisting} />
            <span className="text-sm">{t('markup.overrideExisting')}</span>
          </label>
          <p className="text-xs text-muted-foreground">
            {overrideExisting ? t('markup.overrideExistingHint') : t('markup.skipExistingHint')}
          </p>
        </div>

        <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
          <li>{t('markup.precedenceNote')}</li>
          <li>
            {t('markup.newPartsNote', {
              sellPrice: t('form.sellPrice'),
              unitCost: t('form.unitCost'),
            })}
          </li>
        </ul>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          {t('markup.cancel')}
        </Button>
        <Button variant="outline" onClick={() => save(false)} disabled={blocked}>
          {t('markup.save')}
        </Button>
        <Button onClick={() => save(true)} disabled={blocked || rows.length === 0}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t('markup.saveAndApply')}
        </Button>
      </DialogFooter>
    </>
  )
}
