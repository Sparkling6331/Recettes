export type Difficulty = 'Facile' | 'Moyen' | 'Difficile'
export type Cost = '€' | '€€' | '€€€'

export interface Ingredient {
  id: string
  name: string
  plural: string
  /** null : à volonté. */
  qty: number | null
  /** '' : se compte à la pièce. */
  unit: string
  /** Ne se coupe pas, comme les œufs. */
  whole: boolean
  /** Poids et valeurs nutritives de toute la quantité `qty`. */
  grams: number | null
  kcal: number | null
  protein: number | null
  fat: number | null
  carbs: number | null
}

/** Ce qu'une étape prend d'un ingrédient. `label` : quand elle le nomme autrement (blancs, zestes). */
export interface Use { ing: string; share: number; label?: string; labelPlural?: string }

/** Dans `text`, {1} désigne uses[0], {2} uses[1], etc. */
export interface Step { id: string; text: string; minutes: number | null; uses: Use[]; photos: string[] }

export interface Recipe {
  id: string
  updatedAt?: number
  /** Date de mise à la corbeille. Absente : la recette est dans le livre. */
  deletedAt?: number
  title: string
  /** Identifiant d'une catégorie, ou '' . */
  category: string
  servings: number
  difficulty: Difficulty | null
  cost: Cost | null
  /** Minutes de travail, de cuisson et de repos. */
  prep: number | null
  cook: number | null
  rest: number | null
  source: string
  ingredients: Ingredient[]
  steps: Step[]
  /** La première est la couverture. */
  photos: string[]
  favorite?: boolean
  /** Date du dernier appui sur le cœur. Comme `lastCookedAt`, elle se fusionne à part : voir `MARKS`. */
  favoriteAt?: number
  /** Étiquettes libres (ex. Végétarien, Rapide, Hiver). */
  tags?: string[]
  cookedCount?: number
  cookingEvents?: string[]
  lastCookedAt?: number
}

export interface Note { id: string; updatedAt?: number; recipeId: string; stepId: string | null; author: string; text: string; createdAt: number }

export interface Category { id: string; updatedAt?: number; name: string; order: number }
