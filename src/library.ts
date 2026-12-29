import { createContext, useContext } from 'react'
import { db } from './db.ts'
import type { Category, Note, Recipe } from './types.ts'

/** `bin` : les recettes à la corbeille, absentes de `recipes`. */
export interface Library { recipes: Recipe[]; bin: Recipe[]; notes: Note[]; categories: Category[] }

/** Tout le livre, chargé une fois : chaque écran s'affiche d'un coup, ce que demandent les transitions. */
export const LibraryContext = createContext<Library>({ recipes: [], bin: [], notes: [], categories: [] })
export const useLibrary = () => useContext(LibraryContext)

export async function readLibrary(base = db): Promise<Library> {
  const [recipes, notes, categories] = await Promise.all([base.recipes.toArray(), base.notes.toArray(), base.categories.toArray()])
  return {
    recipes: recipes.filter(r => r.deletedAt === undefined).sort((a, b) => a.title.localeCompare(b.title, 'fr')),
    bin: recipes.filter(r => r.deletedAt !== undefined).sort((a, b) => b.deletedAt! - a.deletedAt!),
    notes,
    categories: categories.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fr')),
  }
}

export const editRecipe = (id: string, change: (recipe: Recipe) => void) =>
  db.recipes.where('id').equals(id).modify(recipe => { change(recipe) })

export const setFavorite = (id: string, on: boolean) => editRecipe(id, r => {
  if (on) r.favorite = true
  else delete r.favorite
  r.favoriteAt = Math.max(Date.now(), (r.favoriteAt ?? 0) + 1)
})

export const markCooked = (id: string) => editRecipe(id, r => {
  r.cookedCount = (r.cookedCount ?? 0) + 1
  r.cookingEvents = [...(r.cookingEvents ?? []), crypto.randomUUID()]
  r.lastCookedAt = Date.now()
})
