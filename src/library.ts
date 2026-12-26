import { createContext, useContext } from 'react'
import { db } from './db.ts'
import type { Category, Note, Recipe } from './types.ts'

export interface Library { recipes: Recipe[]; notes: Note[]; categories: Category[] }

/** Tout le livre, chargé une fois : chaque écran s'affiche d'un coup, ce que demandent les transitions. */
export const LibraryContext = createContext<Library>({ recipes: [], notes: [], categories: [] })
export const useLibrary = () => useContext(LibraryContext)

export async function readLibrary(): Promise<Library> {
  const [recipes, notes, categories] = await Promise.all([db.recipes.toArray(), db.notes.toArray(), db.categories.toArray()])
  return {
    recipes: recipes.sort((a, b) => a.title.localeCompare(b.title, 'fr')),
    notes,
    categories: categories.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fr')),
  }
}

export const editRecipe = (id: string, change: (recipe: Recipe) => void) =>
  db.recipes.where('id').equals(id).modify(recipe => { change(recipe) })
