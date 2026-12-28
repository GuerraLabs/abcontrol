'use client'

import { useTranslations } from 'next-intl'
import { SearchableSelect } from '@/components/ui/searchable-select'

/** The option that clears the field. */
const NONE = '__none__'

/** Picks a supplier, a category or a location for a part from the workshop's own names. */
export function CatalogSelect({
  id,
  value,
  onChange,
  names,
  labelOf = (name) => name,
  placeholder,
  noneLabel,
  emptyText,
  canCreate = false,
}: {
  id: string
  value: string
  onChange: (name: string) => void
  names: readonly string[]
  /** How a stored name reads on screen, when that is not the name itself. */
  labelOf?: (name: string) => string
  placeholder: string
  /** The choice that clears the field. */
  noneLabel: string
  /** Shown when nothing matches and nothing can be added. */
  emptyText: string
  /** Whether a name that is not in the list may be added from here. */
  canCreate?: boolean
}) {
  const t = useTranslations('inventory.form')
  // A name the list does not have, or not yet, is still what the part has.
  const listed = value && !names.includes(value) ? [value, ...names] : names

  return (
    <SearchableSelect
      id={id}
      value={value || undefined}
      onValueChange={(next) => onChange(next === NONE ? '' : next)}
      options={[
        ...(value ? [{ value: NONE, label: noneLabel }] : []),
        ...listed.map((name) => ({
          value: name,
          label: labelOf(name),
          // The stored name finds it too.
          keywords: name,
        })),
      ]}
      placeholder={placeholder}
      emptyText={emptyText}
      searchPlaceholder={canCreate ? t('categorySearch') : undefined}
      searchable
      onCreate={canCreate ? onChange : undefined}
      createLabel={(name) => t('categoryCreate', { name })}
    />
  )
}
