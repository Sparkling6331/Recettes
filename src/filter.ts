import { useMemo, useState } from 'react'
import { useLibrary } from './library.ts'
import { search } from './search.ts'

export interface Filter { query: string; category: string | null }

/** Gardé d'un écran à l'autre. */
let last: Filter = { query: '', category: null }

export function useFilter() {
  const { recipes } = useLibrary()
  const [filter, setFilter] = useState(last)
  const change = (next: Partial<Filter>) => { last = { ...filter, ...next }; setFilter(last) }
  const found = useMemo(() => search(recipes, filter.query, filter.category), [recipes, filter])
  return { filter, change, found }
}
