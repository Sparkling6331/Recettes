import type { Recipe } from './types.ts'
import { normalize } from './text.ts'

const LINKS = new Set(['a', 'au', 'aux', 'd', 'de', 'des', 'du', 'en', 'et', 'l', 'la', 'le', 'les'])
const wordsOf = (text: string) => normalize(text).split(/[^a-z0-9]+/).filter(Boolean)
const singular = (word: string) => (word.length > 3 ? word.replace(/s$|(?<=[aeo]u)x$/, '') : word)

export interface Found { recipe: Recipe; hits: string[] }

/** Chaque mot cherché doit commencer un mot du titre ou d'un ingrédient. `hits` : les ingrédients trouvés. */
export function search(recipes: Recipe[], query: string, category: string | null): Found[] {
  const wanted = wordsOf(query).filter(w => !LINKS.has(w)).map(singular)
  const found = (words: string[], w: string) => words.some(x => x.startsWith(w))
  return recipes.flatMap(recipe => {
    if (category && recipe.category !== category) return []
    const title = wordsOf(recipe.title)
    const ingredients = recipe.ingredients.map(i => ({ label: i.plural || i.name, words: wordsOf(`${i.name} ${i.plural}`) }))
    if (!wanted.every(w => found(title, w) || ingredients.some(i => found(i.words, w)))) return []
    return [{ recipe, hits: ingredients.filter(i => wanted.some(w => found(i.words, w))).map(i => i.label) }]
  })
}
