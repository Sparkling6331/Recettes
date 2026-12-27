import { useMemo, useState } from 'react'
import { useLibrary } from './library.ts'
import { search, type SortBy } from './search.ts'

export interface Filter {
  query: string
  category: string | null
  favorites: boolean
  quick: boolean
  tag: string | null
  sort: SortBy
}

/** Gardé d'un écran à l'autre. */
let last: Filter = { query: '', category: null, favorites: false, quick: false, tag: null, sort: 'alpha' }

export function useFilter() {
  const { recipes } = useLibrary()
  const [filter, setFilter] = useState(last)
  const change = (next: Partial<Filter>) => { last = { ...filter, ...next }; setFilter(last) }
  const found = useMemo(
    () => search(recipes, filter.query, filter.category, { favorites: filter.favorites, quick: filter.quick, tag: filter.tag, sort: filter.sort }),
    [recipes, filter],
  )
  return { filter, change, found }
}
