import type { Ingredient, Recipe, Step } from './types.ts'

export const emptyIngredient = (): Ingredient => ({
  id: crypto.randomUUID(), name: '', plural: '', qty: null, unit: '', whole: false, grams: null, kcal: null, protein: null, fat: null, carbs: null,
})
export const emptyStep = (): Step => ({ id: crypto.randomUUID(), text: '', minutes: null, uses: [], photos: [] })
export const emptyRecipe = (): Recipe => ({
  id: crypto.randomUUID(), title: '', category: '', servings: 4, difficulty: null, cost: null, prep: null, cook: null, rest: null, source: '',
  ingredients: [emptyIngredient()], steps: [emptyStep()], photos: [],
})

const editStep = (recipe: Recipe, index: number, change: (step: Step) => Step): Recipe =>
  ({ ...recipe, steps: recipe.steps.map((s, i) => (i === index ? change(s) : s)) })

/** La part d'un ingrédient qu'aucune étape n'utilise encore. */
export function restShare(recipe: Recipe, ing: string, except?: { step: number; use: number }): number {
  const used = recipe.steps.flatMap((s, i) => s.uses.filter((u, k) => u.ing === ing && !(i === except?.step && k === except.use)))
  const rest = 1 - used.reduce((sum, u) => sum + u.share, 0)
  return rest > 0.001 ? rest : 0
}

/** Ajoute un ingrédient à une étape, avec son repère à la position `at` du texte. */
export function addUse(recipe: Recipe, index: number, ing: string, at: number): Recipe {
  const share = restShare(recipe, ing)
  return editStep(recipe, index, step => {
    const before = step.text.slice(0, at), after = step.text.slice(at)
    const mark = `${/\S$/.test(before) ? ' ' : ''}{${step.uses.length + 1}}${/^[\p{L}\d{]/u.test(after) ? ' ' : ''}`
    return { ...step, text: before + mark + after, uses: [...step.uses, { ing, share }] }
  })
}

export function removeUse(recipe: Recipe, index: number, use: number): Recipe {
  return editStep(recipe, index, step => ({
    ...step,
    text: step.text.replace(/( ?)\{(\d+)\}/g, (all, space: string, digits: string) => {
      const n = Number(digits)
      return n === use + 1 ? '' : n > use + 1 ? `${space}{${n - 1}}` : all
    }).trimStart(),
    uses: step.uses.filter((_, k) => k !== use),
  }))
}

export function removeIngredient(recipe: Recipe, ing: string): Recipe {
  let next = { ...recipe, ingredients: recipe.ingredients.filter(x => x.id !== ing) }
  recipe.steps.forEach((step, i) => {
    for (let k = step.uses.length - 1; k >= 0; k--) if (step.uses[k].ing === ing) next = removeUse(next, i, k)
  })
  return next
}

/** Déplace un élément d'un rang. */
export function moved<T>(list: T[], index: number, by: number): T[] {
  const next = [...list], [item] = next.splice(index, 1)
  next.splice(index + by, 0, item)
  return next
}

/** `next` prend la place de `old`. Les photos des anciennes étapes rejoignent celles de la recette, pour n'en perdre aucune. */
export function replaceRecipe(old: Recipe, next: Recipe): Recipe {
  return {
    ...next,
    id: old.id,
    ...(old.favorite && { favorite: true }),
    ...(old.favoriteAt && { favoriteAt: old.favoriteAt }),
    ...(old.cookedCount && { cookedCount: old.cookedCount }),
    ...(old.cookingEvents && { cookingEvents: old.cookingEvents }),
    ...(old.lastCookedAt && { lastCookedAt: old.lastCookedAt }),
    ...(!next.tags?.length && old.tags?.length && { tags: old.tags }),
    photos: [...new Set([...old.photos, ...next.photos, ...old.steps.flatMap(s => s.photos)])],
  }
}

/** `next` est une nouvelle lecture de `old`, avant enregistrement : toutes les photos suivent, à leur étape si le compte n'a pas changé. */
export function carryPhotos(old: Recipe, next: Recipe): Recipe {
  const aligned = old.steps.length === next.steps.length
  return {
    ...next,
    photos: [...old.photos, ...(aligned ? [] : old.steps.flatMap(s => s.photos))],
    steps: aligned ? next.steps.map((s, i) => ({ ...s, photos: old.steps[i].photos })) : next.steps,
  }
}
