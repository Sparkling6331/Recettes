import type { Ingredient, Recipe } from './types.ts'
import { normalize } from './text.ts'

const COOKING_SPOONS = ['c. à s.', 'c. à c.']
/** Unités écrites avec une virgule ; les autres prennent des fractions (½, ¼). */
const METRIC = ['g', 'kg', 'ml', 'cl', 'dl', 'l']
/** Unités qui sont des mots, donc avec un pluriel. */
const isWord = (unit: string) => unit !== '' && !METRIC.includes(unit) && !COOKING_SPOONS.includes(unit)

/** Les pas d'arrondi possibles, du plus gros au plus fin. */
const STEPS: Record<string, number[]> = {
  g: [5, 1, 0.1], ml: [5, 1, 0.1], kg: [0.05, 0.005, 0.001], l: [0.05, 0.005, 0.001], cl: [1, 0.5, 0.1], dl: [0.5, 0.1, 0.01],
  'c. à s.': [0.25, 1 / 3], 'c. à c.': [0.25, 1 / 3],
}
const COUNTED = [0.5, 0.25, 1 / 3]
/** Un pas de 5 g ne vaut que si rien, dans la recette, ne pèse moins de quatre fois ce pas. */
const COARSE = [5, 0.05]

export const MAX_SERVINGS = 50

const clean = (n: number) => Math.round(n * 1e6) / 1e6
const snap = (n: number, step: number) => clean(Math.round(n / step) * step)
const near = (n: number, exact: number, margin: number) => n > 0 && Math.abs(n - exact) <= exact * margin + 1e-6

/**
 * La quantité d'un ingrédient pour `servings` personnes, et ce qu'en prend chaque étape.
 * Le total est toujours la somme des parts. Au nombre de personnes d'origine, il ne bouge pas et chaque part est la bonne à 3 % près.
 */
export function portions(ing: Ingredient, shares: number[], servings: number, base: number): { total: number | null; parts: (number | null)[] } {
  if (ing.qty === null) return { total: null, parts: shares.map(() => null) }
  const same = servings === base, exact = ing.qty * servings / base
  const smallest = exact * Math.min(1, ...shares)
  const steps = (STEPS[ing.unit] ?? COUNTED).filter(step => !COARSE.includes(step) || (!same && smallest >= step * 4 - 1e-9))

  let total = clean(exact)
  if (!same) {
    if (ing.whole) total = Math.max(1, Math.round(exact))
    else {
      const step = steps.find(s => near(snap(exact, s), exact, 0.1))
      if (step) total = snap(exact, step)
    }
  }

  // Arrondir le cumul, et non chaque part, garde une somme exacte. Pendant la saisie, les parts peuvent être incomplètes.
  const complete = Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 0.001
  const split = (round: (n: number) => number) => {
    let share = 0, given = 0
    return shares.map((s, i) => {
      share += s
      const until = complete && i === shares.length - 1 ? total : round(total * share)
      const part = clean(until - given)
      given = until
      return part
    })
  }
  // Le pas le plus gros qui ne fausse aucune part ; sinon, pas d'arrondi.
  for (const step of ing.whole ? [1, ...steps] : steps) {
    const parts = split(n => snap(n, step))
    if (parts.every((part, i) => near(part, total * shares[i], same ? 0.03 : 0.25))) return { total, parts }
  }
  return { total, parts: split(clean) }
}

const FRACTIONS: [number, string][] = [[1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']]

function amountText(ing: Ingredient, amount: number): string {
  let n = amount, unit = ing.unit
  if (unit === 'kg' && n < 1) { n *= 1000; unit = 'g' }
  if (unit === 'l' && n < 1) { n *= 100; unit = 'cl' }
  const whole = Math.floor(n), fraction = METRIC.includes(unit) ? undefined : FRACTIONS.find(([f]) => Math.abs(n - whole - f) < 0.005)?.[1]
  const precision = unit === 'kg' || unit === 'l' ? 1000 : 100
  const rounded = Math.round(n * precision) / precision || Number(n.toPrecision(1))
  const number = fraction ? (whole ? `${whole} ${fraction}` : fraction) : String(rounded).replace('.', ',')
  // En français, le pluriel commence à 2.
  return [number, isWord(unit) && n >= 2 ? `${unit}s` : unit].filter(Boolean).join(' ')
}

function nameText(ing: Ingredient, amount: number | null, label?: [string, string]): string {
  const [one, many] = label ?? [ing.name, ing.plural]
  if (amount === null) return one
  return ing.unit || amount >= 2 ? many : one
}

const ASPIRATED_H = /^(haricot|hareng|homard|hachis|harissa|houmous|hot-dog)/

function of(name: string): string {
  const start = normalize(name)
  return /^[aeiou]/.test(start) || (start.startsWith('h') && !ASPIRATED_H.test(start)) ? 'd’' : 'de '
}

/** « 200 g de sucre », « 3 œufs », « ½ aubergine », « sel ». */
export function phrase(ing: Ingredient, amount: number | null, label?: [string, string]): string {
  const name = nameText(ing, amount, label)
  if (amount === null) return name
  return `${amountText(ing, amount)} ${ing.unit ? of(name) : ''}${name}`
}

export type Segment = string | { qty: string }
export interface Scaled {
  ingredients: { id: string; amount: string; name: string }[]
  /** Le texte de chaque étape, découpé pour mettre les quantités en valeur. */
  steps: Segment[][]
  /** Ce que chaque étape utilise. */
  uses: string[][]
}

export function scaled(recipe: Recipe, servings: number): Scaled {
  const byId = new Map(recipe.ingredients.map(ing => {
    const shares = recipe.steps.flatMap(s => s.uses).filter(u => u.ing === ing.id).map(u => u.share)
    return [ing.id, { ing, next: 0, ...portions(ing, shares, servings, recipe.servings) }]
  }))
  const uses = recipe.steps.map(step => step.uses.map(use => {
    const known = byId.get(use.ing)
    if (!known) return '…'
    return phrase(known.ing, known.parts[known.next++], use.label ? [use.label, use.labelPlural || use.label] : undefined)
  }))
  return {
    ingredients: [...byId.values()].map(({ ing, total }) => ({
      id: ing.id,
      amount: total === null ? '' : amountText(ing, total),
      name: nameText(ing, total),
    })),
    steps: recipe.steps.map((step, i) => step.text.split(/(\{\d+\})/).filter(Boolean).map(piece => {
      const n = piece.match(/^\{(\d+)\}$/)?.[1]
      if (!n) return piece
      const text = uses[i][Number(n) - 1]
      return text && text !== '…' ? { qty: text } : '…'
    })),
    uses: uses.map(list => list.filter(text => text !== '…')),
  }
}

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
