import { db, type RecettesDb } from './db.ts'
import type { Recipe } from './types.ts'

/** Recettes de démonstration proposées quand le livre est vide, pour découvrir immédiatement l’app. */
export function starterRecipes(): Recipe[] {
  const now = Date.now()
  return [
    {
      id: crypto.randomUUID(),
      updatedAt: now,
      title: 'Ratatouille confite',
      category: 'plats',
      servings: 4,
      difficulty: 'Facile',
      cost: '€',
      prep: 25,
      cook: 60,
      rest: 0,
      source: 'Recette d’exemple',
      tags: ['Végétarien', 'Été'],
      ingredients: [
        { id: 'ex-r-i1', name: 'aubergine', plural: 'aubergines', qty: 2, unit: '', whole: false, grams: 600, kcal: 150, protein: 6, fat: 1, carbs: 35 },
        { id: 'ex-r-i2', name: 'courgette', plural: 'courgettes', qty: 3, unit: '', whole: false, grams: 600, kcal: 100, protein: 8, fat: 2, carbs: 18 },
        { id: 'ex-r-i3', name: 'poivron rouge', plural: 'poivrons rouges', qty: 2, unit: '', whole: false, grams: 320, kcal: 100, protein: 3, fat: 1, carbs: 20 },
        { id: 'ex-r-i4', name: 'tomate mûre', plural: 'tomates mûres', qty: 600, unit: 'g', whole: false, grams: 600, kcal: 110, protein: 5, fat: 1, carbs: 23 },
        { id: 'ex-r-i5', name: 'oignon', plural: 'oignons', qty: 2, unit: '', whole: false, grams: 200, kcal: 80, protein: 2, fat: 0, carbs: 18 },
        { id: 'ex-r-i6', name: 'gousse d’ail', plural: 'gousses d’ail', qty: 3, unit: '', whole: false, grams: 12, kcal: 18, protein: 1, fat: 0, carbs: 4 },
        { id: 'ex-r-i7', name: 'huile d’olive', plural: 'huile d’olive', qty: 5, unit: 'c. à s.', whole: false, grams: 68, kcal: 600, protein: 0, fat: 68, carbs: 0 },
      ],
      steps: [
        { id: 'ex-r-s1', text: 'Coupe {1}, {2} et {3} en dés réguliers de 2 cm.', minutes: null, uses: [{ ing: 'ex-r-i1', share: 1 }, { ing: 'ex-r-i2', share: 1 }, { ing: 'ex-r-i3', share: 1 }], photos: [] },
        { id: 'ex-r-s2', text: 'Fais fondre {1} et {2} dans {3}, à feu doux.', minutes: 10, uses: [{ ing: 'ex-r-i5', share: 1 }, { ing: 'ex-r-i6', share: 1 }, { ing: 'ex-r-i7', share: 0.4 }], photos: [] },
        { id: 'ex-r-s3', text: 'Saisis séparément aubergines et courgettes dans {1}, puis réunis tout.', minutes: 15, uses: [{ ing: 'ex-r-i7', share: 0.6 }], photos: [] },
        { id: 'ex-r-s4', text: 'Ajoute {1} et laisse confire à couvert.', minutes: 35, uses: [{ ing: 'ex-r-i4', share: 1 }], photos: [] },
      ],
      photos: [],
    },
    {
      id: crypto.randomUUID(),
      updatedAt: now,
      title: 'Velouté de potimarron',
      category: 'entrees',
      servings: 4,
      difficulty: 'Facile',
      cost: '€',
      prep: 15,
      cook: 30,
      rest: 0,
      source: 'Recette d’exemple',
      tags: ['Végétarien', 'Hiver'],
      ingredients: [
        { id: 'ex-p-i1', name: 'potimarron', plural: 'potimarron', qty: 1, unit: 'kg', whole: false, grams: 1000, kcal: 400, protein: 10, fat: 1, carbs: 80 },
        { id: 'ex-p-i2', name: 'oignon', plural: 'oignons', qty: 1, unit: '', whole: false, grams: 100, kcal: 40, protein: 1, fat: 0, carbs: 9 },
        { id: 'ex-p-i3', name: 'bouillon de légumes', plural: 'bouillon de légumes', qty: 80, unit: 'cl', whole: false, grams: 800, kcal: 40, protein: 2, fat: 1, carbs: 5 },
        { id: 'ex-p-i4', name: 'crème liquide', plural: 'crème liquide', qty: 10, unit: 'cl', whole: false, grams: 100, kcal: 300, protein: 2, fat: 30, carbs: 3 },
        { id: 'ex-p-i5', name: 'beurre', plural: 'beurre', qty: 20, unit: 'g', whole: false, grams: 20, kcal: 150, protein: 0, fat: 16, carbs: 0 },
      ],
      steps: [
        { id: 'ex-p-s1', text: 'Coupe {1} en cubes, sans l’éplucher.', minutes: null, uses: [{ ing: 'ex-p-i1', share: 1 }], photos: [] },
        { id: 'ex-p-s2', text: 'Fais suer {1} dans {2}.', minutes: 5, uses: [{ ing: 'ex-p-i2', share: 1 }, { ing: 'ex-p-i5', share: 1 }], photos: [] },
        { id: 'ex-p-s3', text: 'Ajoute le potimarron et {1}, laisse cuire.', minutes: 25, uses: [{ ing: 'ex-p-i3', share: 1 }], photos: [] },
        { id: 'ex-p-s4', text: 'Mixe avec {1} et rectifie l’assaisonnement.', minutes: null, uses: [{ ing: 'ex-p-i4', share: 1 }], photos: [] },
      ],
      photos: [],
    },
    {
      id: crypto.randomUUID(),
      updatedAt: now,
      title: 'Mousse au chocolat',
      category: 'desserts',
      servings: 6,
      difficulty: 'Moyen',
      cost: '€',
      prep: 20,
      cook: 0,
      rest: 180,
      source: 'Recette d’exemple',
      tags: ['Rapide', 'Sans gluten'],
      ingredients: [
        { id: 'ex-m-i1', name: 'chocolat noir', plural: 'chocolat noir', qty: 200, unit: 'g', whole: false, grams: 200, kcal: 1100, protein: 15, fat: 80, carbs: 80 },
        { id: 'ex-m-i2', name: 'œuf', plural: 'œufs', qty: 6, unit: '', whole: true, grams: 330, kcal: 470, protein: 41, fat: 32, carbs: 2 },
        { id: 'ex-m-i3', name: 'sucre', plural: 'sucre', qty: 30, unit: 'g', whole: false, grams: 30, kcal: 120, protein: 0, fat: 0, carbs: 30 },
        { id: 'ex-m-i4', name: 'sel', plural: 'sel', qty: 1, unit: 'pincée', whole: false, grams: 1, kcal: 0, protein: 0, fat: 0, carbs: 0 },
      ],
      steps: [
        { id: 'ex-m-s1', text: 'Fais fondre {1} au bain-marie.', minutes: 5, uses: [{ ing: 'ex-m-i1', share: 1 }], photos: [] },
        { id: 'ex-m-s2', text: 'Sépare {1} et ajoute les jaunes hors du feu.', minutes: null, uses: [{ ing: 'ex-m-i2', share: 1 }], photos: [] },
        { id: 'ex-m-s3', text: 'Monte les blancs avec {1} puis {2}.', minutes: 5, uses: [{ ing: 'ex-m-i4', share: 1 }, { ing: 'ex-m-i3', share: 1 }], photos: [] },
        { id: 'ex-m-s4', text: 'Incorpore délicatement et réfrigère.', minutes: 180, uses: [], photos: [] },
      ],
      photos: [],
    },
  ]
}

export async function addStarterRecipes(base: RecettesDb = db): Promise<void> {
  await base.recipes.bulkAdd(starterRecipes())
}
