import { db, type RecettesDb } from './db.ts'
import { asNumber, asUnit } from './importFormat.ts'
import { portions } from './quantities.ts'
import { canonical } from './sync/merge.ts'
import { normalize } from './text.ts'
import type { Recipe } from './types.ts'

export const AISLES = [
  'Fruits & légumes',
  'Crémerie & œufs',
  'Boucherie & poisson',
  'Épicerie & boulangerie',
  'Boissons & surgelés',
  'Autres',
] as const
export type Aisle = (typeof AISLES)[number]

export interface ShoppingItem {
  week?: string
  id: string
  /** Clé normalisée (nom singulier + groupe d'unité) pour fusionner les doublons. */
  key: string
  name: string
  plural: string
  qty: number | null
  /** Unité de base stockée : 'g' pour les masses, 'ml' pour les volumes, sinon l'unité d'origine. */
  unit: string
  aisle: Aisle
  checked: boolean
  sources: string[]
  /** L'envoi vers Alexa qui l'a coché (voir alexa.ts). */
  alexa?: string
  /** Home Assistant l'a pris : les autres appareils peuvent le dire. */
  arrived?: boolean
  /** Date d'ajout : fixe l'ordre dans le rayon. */
  at: number
  updatedAt?: number
}

const AISLE_PATTERNS: [Aisle, RegExp][] = [
  // Les noms composés d'abord : le lait de coco n'est pas en crémerie.
  ['Épicerie & boulangerie', /\b(pois chiches?|(lait|creme|noix) de coco|chocolat|sauce|concentre|coulis|bouillon|beurre de cacahuetes?|creme de marrons?|fleur d.oranger)\b/],
  ['Fruits & légumes', /\b(aubergine|courgette|poivron|tomate|oignon|echalote|ail|citron|orange|pomme|poire|fraise|framboise|cerise|banane|potimarron|courge|carotte|poireau|epinard|salade|laitue|roquette|concombre|avocat|brocoli|chou|haricot|petit pois|pois|champignon|patate|pomme de terre|radis|celeri|fenouil|betterave|navet|asperge|artichaut|basilic|persil|coriandre|menthe|ciboulette|thym|romarin|laurier|gingembre|mangue|peche|abricot|prune|raisin|melon|pasteque|kiwi|myrtille|cresson)\b/],
  ['Crémerie & œufs', /\b(beurre|creme|lait|oeuf|fromage|emmental|comte|gruyere|parmesan|mozzarella|burrata|chevre|roquefort|camembert|brie|feta|ricotta|mascarpone|yaourt|yahourt|faisselle|fromage blanc|margarine)\b/],
  ['Boucherie & poisson', /\b(poulet|dinde|canard|boeuf|veau|porc|agneau|lardon|jambon|bacon|saucisse|chorizo|merguez|viande|steak|escalope|magret|saumon|thon|cabillaud|colin|truite|bar|dorade|sardine|maquereau|crevette|gambas|moule|saint-jacques|calamar|poisson|crabe|homard|hareng)\b/],
  ['Épicerie & boulangerie', /\b(farine|sucre|cassonade|miel|sirop|chocolat|cacao|vanille|levure|bicarbonate|maizena|fecule|pate|spaghetti|tagliatelle|linguine|macaroni|lasagne|riz|semoule|quinoa|lentille|pois chiche|boulgour|huile|vinaigre|moutarde|mayonnaise|ketchup|sauce|soja|bouillon|sel|poivre|curry|cumin|paprika|cannelle|muscade|curcuma|piment|herbe|pain|baguette|brioche|biscuit|chapelure|noix|noisette|amande|pistache|pignon|olive|capre|cornichon|confiture|pate sablee|pate feuilletee|pate brisee|cafe|the)\b/],
  ['Boissons & surgelés', /\b(vin|biere|cidre|champagne|rhum|cognac|liqueur|jus|eau|soda|glace|sorbet|surgele)\b/],
]

export function guessAisle(name: string): Aisle {
  // Au singulier aussi, mais « radis » et « pois » gardent leur s.
  const plain = normalize(name), single = plain.replace(/s\b|(?<=[aeo]u)x\b/g, '')
  return AISLE_PATTERNS.find(([, re]) => re.test(plain) || re.test(single))?.[0] ?? 'Autres'
}

/** Ramène les unités de masse en grammes et de volume en millilitres pour les additionner. */
export function normalizeUnit(qty: number | null, unit: string): { qty: number | null; unit: string; group: string } {
  const cleanUnit = asUnit(unit)
  if (qty === null) return { qty: null, unit: cleanUnit, group: `free:${cleanUnit}` }
  if (cleanUnit === 'kg') return { qty: qty * 1000, unit: 'g', group: 'mass' }
  if (cleanUnit === 'g') return { qty, unit: 'g', group: 'mass' }
  if (cleanUnit === 'l') return { qty: qty * 1000, unit: 'ml', group: 'vol' }
  if (cleanUnit === 'dl') return { qty: qty * 100, unit: 'ml', group: 'vol' }
  if (cleanUnit === 'cl') return { qty: qty * 10, unit: 'ml', group: 'vol' }
  if (cleanUnit === 'ml') return { qty, unit: 'ml', group: 'vol' }
  return { qty, unit: cleanUnit, group: `u:${normalize(cleanUnit)}` }
}

export const singularKey = (name: string) =>
  normalize(name).split(/[^a-z0-9]+/).filter(Boolean).map(w => (w.length > 3 ? w.replace(/s$|(?<=[aeo]u)x$/, '') : w)).join(' ')

const FRACTIONS: [number, string][] = [[1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']]
const METRIC = new Set(['g', 'kg', 'ml', 'cl', 'dl', 'l'])
const SPOONS = new Set(['c. à s.', 'c. à c.'])

export function formatShoppingAmount(item: Pick<ShoppingItem, 'qty' | 'unit'>): string {
  if (item.qty === null) return ''
  let n = item.qty
  let unit = item.unit
  if (unit === 'g' && n >= 1000) { n /= 1000; unit = 'kg' }
  else if (unit === 'ml' && n >= 1000) { n /= 1000; unit = 'l' }
  else if (unit === 'ml' && n >= 10 && Math.abs(n % 10) < 0.01) { n /= 10; unit = 'cl' }

  const whole = Math.floor(n)
  const fraction = METRIC.has(unit) ? undefined : FRACTIONS.find(([f]) => Math.abs(n - whole - f) < 0.01)?.[1]
  const rounded = Math.round(n * 100) / 100 || Number(n.toPrecision(1))
  const num = fraction ? (whole ? `${whole} ${fraction}` : fraction) : String(rounded).replace('.', ',')
  const wordUnit = unit && !METRIC.has(unit) && !SPOONS.has(unit)
  return [num, wordUnit && n >= 2 ? `${unit}s` : unit].filter(Boolean).join(' ')
}

export function formatShoppingLabel(item: Pick<ShoppingItem, 'name' | 'plural' | 'qty' | 'unit'>): string {
  const plural = item.plural || item.name
  if (item.qty === null) return item.name
  return item.unit || item.qty >= 2 ? plural : item.name
}

export interface IncomingIngredient {
  name: string
  plural?: string
  qty: number | null
  unit: string
  source?: string
}

/** Fusionne une liste d'ingrédients entrants dans une liste de courses existante. */
export function mergeShoppingItems(existing: ShoppingItem[], incoming: IncomingIngredient[]): ShoppingItem[] {
  const next = existing.map(item => ({ ...item, sources: [...item.sources] }))
  // Deux appareils peuvent avoir créé le même article : l'ajout va à la ligne qui reste à acheter.
  const byKey = new Map<string, ShoppingItem>()
  for (const item of next) {
    if (item.week) continue
    const known = byKey.get(item.key)
    if (!known || (known.checked && !item.checked)) byKey.set(item.key, item)
  }
  let last = next.reduce((max, item) => Math.max(max, item.at), 0)

  for (const raw of incoming) {
    const name = raw.name.trim()
    if (!name) continue
    const plural = (raw.plural || name).trim()
    const norm = normalizeUnit(raw.qty, raw.unit)
    const key = `${singularKey(name)}::${norm.group}`
    const found = byKey.get(key)
    if (found && !found.checked) {
      if (found.qty !== null && norm.qty !== null) found.qty = Math.round((found.qty + norm.qty) * 1000) / 1000
      if (raw.source && !found.sources.includes(raw.source)) found.sources.push(raw.source)
      delete found.alexa
      delete found.arrived
      continue
    }
    // Coché : déjà acheté, seul le nouveau besoin compte. Sous un nouvel identifiant : un appareil qui
    // retire l'ancien achat au même moment n'emporte pas ce qui vient d'être redemandé.
    const created: ShoppingItem = {
      id: crypto.randomUUID(),
      key,
      name: found?.name ?? name,
      plural: found?.plural ?? plural,
      qty: norm.qty,
      unit: found?.unit ?? norm.unit,
      aisle: found?.aisle ?? guessAisle(`${name} ${plural}`),
      checked: false,
      sources: raw.source ? [raw.source] : [],
      at: last = Math.max(Date.now(), last + 1),
    }
    if (found) next.splice(next.indexOf(found), 1)
    next.push(created)
    byKey.set(key, created)
  }
  return next
}

/** Parse une saisie libre courte (« 200 g de farine », « 2 l lait », « 3 avocats », « Pain »). */
export function parseManualItem(line: string): IncomingIngredient | null {
  const trimmed = line.trim()
  if (!trimmed) return null
  // L'unité est un mot entier : sinon « 2 laitues » se lit « 2 l d'aitues ».
  const match = trimmed.match(/^(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|[½⅓⅔¼¾])\s*(?:(g|gr|grammes?|kg|kilos?|ml|cl|dl|l|litres?|c\.?\s*à\s*[sc]\.?|pincées?|sachets?|tranches?|boîtes?|boites?|bouteilles?|bottes?)(?!\p{L}))?\s*(?:d['’]|de\s+)?(.+)$/iu)
  if (match) {
    const qty = asNumber(match[1])
    const unit = match[2] ? asUnit(match[2]) : ''
    const name = match[3].trim()
    if (qty !== null && name) return { name, plural: name, qty, unit }
  }
  return { name: trimmed, plural: trimmed, qty: null, unit: '' }
}

/** Formate la liste de courses par rayon pour le partage texte. */
export function formatShoppingText(items: ShoppingItem[]): string {
  const todo = items.filter(i => !i.checked)
  const list = todo.length ? todo : items
  const lines: string[] = ['Liste de courses']
  for (const aisle of AISLES) {
    const group = list.filter(i => i.aisle === aisle)
    if (!group.length) continue
    lines.push('', aisle)
    for (const item of group) {
      const amount = formatShoppingAmount(item)
      lines.push(`- ${amount ? `${amount} ` : ''}${formatShoppingLabel(item)}`)
    }
  }
  return lines.join('\n')
}

export async function readShopping(base: RecettesDb = db): Promise<ShoppingItem[]> {
  return (await base.shopping.toArray()).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
}

/** Lit, change et écrit d'un seul tenant. Seules les lignes changées sont réécrites : les autres gardent leur date. */
export function editShopping(change: (items: ShoppingItem[]) => ShoppingItem[], base: RecettesDb = db): Promise<void> {
  return base.transaction('rw', base.shopping, async () => {
    const items = await readShopping(base)
    const before = new Map(items.map(i => [i.id, canonical(i)]))
    const after = change(items)
    const kept = new Set(after.map(i => i.id))
    await base.shopping.bulkDelete([...before.keys()].filter(id => !kept.has(id)))
    for (const item of after) if (before.get(item.id) !== canonical(item)) await base.shopping.put(item)
  })
}

/** Ajoute les ingrédients d'une recette (adaptés au nombre de personnes) à la liste de courses. */
export async function addRecipeToShopping(
  recipe: Recipe,
  servings: number,
  excludeIds: string[] = [],
  base: RecettesDb = db,
): Promise<{ added: number; skipped: number }> {
  const excluded = new Set(excludeIds)
  const candidates = recipe.ingredients.filter(i => !excluded.has(i.id))
  const chosen = candidates.length ? candidates : recipe.ingredients
  const skipped = candidates.length ? recipe.ingredients.length - candidates.length : 0

  const incoming: IncomingIngredient[] = chosen.map(ing => {
    const shares = recipe.steps.flatMap(s => s.uses).filter(u => u.ing === ing.id).map(u => u.share)
    const { total } = portions(ing, shares, servings, recipe.servings)
    return { name: ing.name, plural: ing.plural, qty: total, unit: ing.unit, source: recipe.title }
  })

  await editShopping(items => mergeShoppingItems(items, incoming), base)
  return { added: incoming.length, skipped }
}

export async function addManualShoppingItem(text: string, base: RecettesDb = db): Promise<boolean> {
  const parsed = parseManualItem(text)
  if (!parsed) return false
  await editShopping(items => mergeShoppingItems(items, [parsed]), base)
  return true
}

export function toggleShoppingItem(id: string, base: RecettesDb = db): Promise<void> {
  return editShopping(items => items.map(i => (i.id !== id ? i : {
    ...i,
    // Décoché, donc redemandé : sous un nouvel identifiant, un retrait fait ailleurs sans le savoir ne l'emporte pas.
    ...(i.checked && { id: crypto.randomUUID(), updatedAt: undefined }),
    checked: !i.checked,
    alexa: undefined,
    arrived: undefined,
  })), base)
}

export function removeShoppingItem(id: string, base: RecettesDb = db): Promise<void> {
  return editShopping(items => items.filter(i => i.id !== id), base)
}

/** Ce qui est arrivé dans Alexa n'a plus besoin de rester ici très longtemps. */
const SENT_KEPT = 3 * 86_400_000

/** Retire les articles cochés par un envoi à Alexa, une fois le délai passé depuis leur arrivée. */
export function dropSentShopping(base: RecettesDb = db, now = Date.now()): Promise<void> {
  return editShopping(items => items.filter(i => !(i.checked && i.arrived && (i.updatedAt ?? now) < now - SENT_KEPT)), base)
}

export function clearCheckedShopping(base: RecettesDb = db): Promise<void> {
  return editShopping(items => items.filter(i => !i.checked), base)
}

export function clearAllShopping(base: RecettesDb = db): Promise<void> {
  return editShopping(() => [], base)
}
