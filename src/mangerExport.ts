import type { Recipe } from './types.ts'

/** La recette au format que l'app Manger sait coller, pour les personnes d'origine. `missing` : ingrédients sans poids ou sans valeurs. */
export function toManger(recipe: Recipe): { text: string; missing: string[] } {
  const kept = recipe.ingredients.filter(i => i.qty !== null || i.grams !== null)
  return {
    text: JSON.stringify({
      app: 'recettes', type: 'recette', version: 1, name: recipe.title, servings: recipe.servings,
      ingredients: kept.map(i => ({ name: i.plural || i.name, quantity: i.grams ?? 0, calories: i.kcal ?? 0, proteins: i.protein ?? 0, carbs: i.carbs ?? 0, fats: i.fat ?? 0 })),
    }),
    missing: kept.filter(i => [i.grams, i.kcal, i.protein, i.carbs, i.fat].includes(null)).map(i => i.plural || i.name),
  }
}
