import type { Ingredient, Recipe } from './types.ts'
import { normalize } from './text.ts'

const COOKING_SPOONS = ['c. à s.', 'c. à c.']
/** Unités écrites avec une virgule ; les autres prennent des fractions (½, ¼). */
const METRIC = ['g', 'kg', 'ml', 'cl', 'l']
/** Unités qui sont des mots, donc avec un pluriel. */
const isWord = (unit: string) => unit !== '' && !METRIC.includes(unit) && !COOKING_SPOONS.includes(unit)

/** Le pas d'arrondi, choisi d'après la plus petite quantité à afficher. */
function stepFor(ing: Ingredient, smallest: number): number {
  if (ing.whole) return 1
  if (ing.unit === 'g' || ing.unit === 'ml') return smallest < 20 ? 1 : 5
  if (ing.unit === 'cl') return smallest < 10 ? 0.5 : 1
  if (ing.unit === 'kg' || ing.unit === 'l') return 0.05
  return COOKING_SPOONS.includes(ing.unit) ? 0.25 : 0.5
}

const clean = (n: number) => Math.round(n * 1e6) / 1e6

/**
 * La quantité d'un ingrédient pour `servings` personnes, et ce qu'en prend chaque étape.
 * Le total est toujours la somme des parts, et rien ne bouge au nombre de personnes d'origine.
 */
export function portions(ing: Ingredient, shares: number[], servings: number, base: number): { total: number | null; parts: (number | null)[] } {
  if (ing.qty === null) return { total: null, parts: shares.map(() => null) }
  const exact = ing.qty * servings / base
  const step = stepFor(ing, exact * Math.min(1, ...shares))
  const snap = (n: number) => clean(Math.round(n / step) * step)
  const target = servings === base ? ing.qty : Math.max(step, snap(exact))
  if (!shares.length) return { total: target, parts: [] }

  // Arrondir le cumul, et non chaque part, garde une somme exacte. Pendant la saisie, les parts peuvent être incomplètes.
  const complete = Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 0.001
  let share = 0, given = 0
  const parts = shares.map((s, i) => {
    share += s
    const until = complete && i === shares.length - 1 ? target : snap(target * share)
    const part = clean(until - given)
    given = until
    // Une étape qui utilise un ingrédient en montre toujours un peu.
    return part > 0 ? part : step
  })
  return { total: complete ? clean(parts.reduce((a, b) => a + b, 0)) : target, parts }
}

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' }

function amountText(ing: Ingredient, amount: number): string {
  let n = amount, unit = ing.unit
  if (unit === 'kg' && n < 1) { n *= 1000; unit = 'g' }
  if (unit === 'l' && n < 1) { n *= 100; unit = 'cl' }
  const whole = Math.floor(n), fraction = METRIC.includes(unit) ? undefined : FRACTIONS[clean(n - whole)]
  const number = fraction ? (whole ? `${whole} ${fraction}` : fraction) : String(clean(n)).replace('.', ',')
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
