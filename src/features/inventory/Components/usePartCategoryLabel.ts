'use client'

import { useTranslations } from 'next-intl'
import { useCallback } from 'react'
import { knownCategoryKey } from '../Lib/partCategories'

/** A part category as the reader should see it; the workshop's own names pass through. */
export function usePartCategoryLabel(): (category: string) => string {
  const t = useTranslations('inventory.categoryNames')
  return useCallback(
    (category) => {
      const key = knownCategoryKey(category)
      return key ? t(key) : category
    },
    [t]
  )
}
