import type { Recipe, Difficulty, Cost } from './types.ts'
import { normalize } from './text.ts'

const LINKS = new Set(['a', 'au', 'aux', 'd', 'de', 'des', 'du', 'en', 'et', 'l', 'la', 'le', 'les'])
const wordsOf = (text: string) => normalize(text).split(/[^a-z0-9]+/).filter(Boolean)
const singular = (word: string) => (word.length > 3 ? word.replace(/s$|(?<=[aeo]u)x$/, '') : word)

export type SortBy = 'alpha' | 'recent' | 'fast' | 'cooked'
export interface SearchOptions {
  photo?: boolean
  untried?: boolean
  total?: number|null
  favorites?: boolean
  quick?: boolean
  tag?: string | null
  sort?: SortBy
  difficulty?: Difficulty | null
  cost?: Cost | null
  maxMinutes?: number | null
}
export interface Found { recipe: Recipe; hits: string[] }

/** Temps actif (préparation + cuisson), ou null si aucun des deux n'est renseigné. */
export function activeMinutes(recipe: Recipe): number | null {
  if (recipe.prep === null && recipe.cook === null) return null
  return (recipe.prep ?? 0) + (recipe.cook ?? 0)
}

/** Toutes les étiquettes utilisées dans le livre, dédoublonnées et triées. */
export function allTags(recipes: Recipe[]): string[] {
  const seen = new Map<string, string>()
  for (const r of recipes) {
    for (const raw of r.tags ?? []) {
      const t = raw.trim()
      if (!t) continue
      const key = normalize(t)
      if (!seen.has(key)) seen.set(key, t)
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Chaque mot cherché doit commencer un mot du titre, d'une étiquette ou d'un ingrédient. `hits` : les ingrédients trouvés. */
export function search(recipes: Recipe[], query: string, category: string | null, options: SearchOptions = {}): Found[] {
  const wanted = wordsOf(query).filter(w => !LINKS.has(w)).map(singular)
  const found = (words: string[], w: string) => words.some(x => x.startsWith(w))
  const tagKey = options.tag ? normalize(options.tag) : null

  const matches = recipes.flatMap(recipe => {
    if (options.photo && !recipe.photos.length) return []
    if (options.untried && recipe.cookedCount) return []
    if (options.total && (recipe.prep === null || recipe.cook === null || recipe.rest === null ||
        recipe.prep + recipe.cook + recipe.rest > options.total)) return []
    if (category && recipe.category !== category) return []
    if (options.favorites && !recipe.favorite) return []
    if (options.quick) {
      const active = activeMinutes(recipe)
      if (active === null || active > 30) return []
    }
    if (options.difficulty && recipe.difficulty !== options.difficulty) return []
    if (options.cost && recipe.cost !== options.cost) return []
    if (options.maxMinutes != null) {
      const active = activeMinutes(recipe)
      if (active === null || active > options.maxMinutes) return []
    }
    const tags = (recipe.tags ?? []).map(t => t.trim()).filter(Boolean)
    if (tagKey && !tags.some(t => normalize(t) === tagKey)) return []

    const title = wordsOf(recipe.title)
    const tagWords = tags.flatMap(wordsOf)
    const ingredients = recipe.ingredients.map(i => ({ label: i.plural || i.name, words: wordsOf(`${i.name} ${i.plural}`) }))
    if (!wanted.every(w => found(title, w) || found(tagWords, w) || ingredients.some(i => found(i.words, w)))) return []
    return [{ recipe, hits: ingredients.filter(i => wanted.some(w => found(i.words, w))).map(i => i.label) }]
  })

  const sort = options.sort ?? 'alpha'
  if (sort === 'recent') {
    matches.sort((a, b) => (b.recipe.updatedAt ?? 0) - (a.recipe.updatedAt ?? 0) || a.recipe.title.localeCompare(b.recipe.title, 'fr'))
  } else if (sort === 'fast') {
    matches.sort((a, b) => (activeMinutes(a.recipe) ?? Infinity) - (activeMinutes(b.recipe) ?? Infinity) || a.recipe.title.localeCompare(b.recipe.title, 'fr'))
  } else if (sort === 'cooked') {
    matches.sort((a, b) => (b.recipe.cookedCount ?? 0) - (a.recipe.cookedCount ?? 0) || (b.recipe.lastCookedAt ?? 0) - (a.recipe.lastCookedAt ?? 0) || a.recipe.title.localeCompare(b.recipe.title, 'fr'))
  }
  return matches
}
