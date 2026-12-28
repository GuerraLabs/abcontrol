'use client'

import { useQuery } from '@tanstack/react-query'
import { Check, ChevronsUpDown, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { getOrganizationRows } from '../Actions/getOrganizationRows'
import { getUserRows } from '../Actions/getUserRows'

export type PickedRecord = { id: string; name: string; email?: string }

const SEARCH_DELAY_MS = 300

/** The first matches; narrowing the search is how the rest are reached. */
async function findRecords(kind: 'user' | 'organization', search: string): Promise<PickedRecord[]> {
  const result =
    kind === 'user'
      ? await getUserRows({ search: search || undefined })
      : await getOrganizationRows({ search: search || undefined })
  if (!result.success || !result.data) throw new Error(result.error)
  return result.data.rows
}

/**
 * Picks one account or one workshop out of the whole platform. The search runs
 * on the server: a cloud install has far too many of either to send along.
 */
export function RecordPicker({
  id,
  kind,
  value,
  onChange,
  memberIds = [],
  disabled,
}: {
  id: string
  kind: 'user' | 'organization'
  value: PickedRecord | null
  onChange: (record: PickedRecord | null) => void
  /** Already joined, so shown but not offered again. */
  memberIds?: string[]
  disabled?: boolean
}) {
  const t = useTranslations('admin.membership')
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const { data, isError, isFetching } = useQuery({
    queryKey: ['admin-record-picker', kind, search],
    queryFn: () => findRecords(kind, search),
    enabled: open,
    // An account or a workshop made a moment ago has to be in the list.
    staleTime: 0,
  })

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setTyped('')
      setSearch('')
    }
  }

  return (
    // Modal: inside a dialog a non-modal popover loses its wheel events to the
    // dialog's scroll lock, and the list cannot be scrolled.
    <Popover open={open} onOpenChange={onOpenChange} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value ? describe(value) : t(kind === 'user' ? 'chooseUser' : 'chooseOrganization')}
          </span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t(kind === 'user' ? 'searchUsers' : 'searchOrganizations')}
            value={typed}
            onValueChange={setTyped}
          />
          <CommandList className="max-h-72">
            {isFetching && !data ? (
              <div className="flex justify-center py-6">
                <Loader2 className="size-4 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <CommandEmpty>{t(isError ? 'searchFailed' : 'noMatches')}</CommandEmpty>
            )}
            <CommandGroup>
              {data?.map((record) => {
                const joined = memberIds.includes(record.id)
                return (
                  <CommandItem
                    key={record.id}
                    value={record.id}
                    disabled={joined}
                    onSelect={() => {
                      onChange({ id: record.id, name: record.name, email: record.email })
                      onOpenChange(false)
                    }}
                  >
                    <Check
                      aria-hidden
                      className={cn(
                        'size-4',
                        value?.id === record.id ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{record.name}</span>
                      {record.email && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {record.email}
                        </span>
                      )}
                    </span>
                    {joined && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {t('alreadyMember')}
                      </span>
                    )}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function describe(record: PickedRecord): string {
  return record.email ? `${record.name} (${record.email})` : record.name
}
