import { useMemo, useState } from 'react'
import { useLibrary } from './library.ts'
import { search, type SortBy } from './search.ts'
import type { Cost, Difficulty } from './types.ts'

export interface Filter {
  query: string
  category: string | null
  favorites: boolean
  quick: boolean
  tag: string | null
  sort: SortBy
  difficulty: Difficulty | null
  cost: Cost | null
  maxMinutes: number | null
}

/** Gardé d'un écran à l'autre. */
let last: Filter = { query: '', category: null, favorites: false, quick: false, tag: null, sort: 'alpha', difficulty: null, cost: null, maxMinutes: null }

export function useFilter() {
  const { recipes } = useLibrary()
  const [filter, setFilter] = useState(last)
  const change = (next: Partial<Filter>) => { last = { ...filter, ...next }; setFilter(last) }
  const found = useMemo(
    () => search(recipes, filter.query, filter.category, {
      favorites: filter.favorites,
      quick: filter.quick,
      tag: filter.tag,
      sort: filter.sort,
      difficulty: filter.difficulty,
      cost: filter.cost,
      maxMinutes: filter.maxMinutes,
    }),
    [recipes, filter],
  )
  return { filter, change, found }
}
