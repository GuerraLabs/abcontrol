'use client'

import { useQuery } from '@tanstack/react-query'
import { getPartFormOptions } from '../Actions/getPartFormOptions'

type PartFormOptions = NonNullable<Awaited<ReturnType<typeof getPartFormOptions>>['data']>

const NOTHING: PartFormOptions = {
  suppliers: [],
  locations: [],
  categories: [],
  markups: [],
  canAddSupplier: false,
  canAddLocation: false,
}

/**
 * The names and markups a part can take, read anew each time a form or dialog
 * that offers them opens: a supplier added in between has to be there.
 */
export function usePartFormOptions(open: boolean) {
  const { data, isError } = useQuery({
    queryKey: ['part-form-options'],
    queryFn: async () => {
      const result = await getPartFormOptions()
      if (!result.success || !result.data) throw new Error(result.error)
      return result.data
    },
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  })
  return { ...(data ?? NOTHING), loaded: data !== undefined, failed: isError }
}
