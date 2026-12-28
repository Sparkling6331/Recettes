import type { Category, Cost, Difficulty, Ingredient, Recipe, Step } from './types.ts'
import { MAX_SERVINGS } from './quantities.ts'
import { normalize } from './text.ts'

const REQUEST = `Transforme la recette que je te donne (lien, photos ou texte, dans ce message ou le suivant) en un seul bloc de code JSON valide, avec des guillemets droits ("), sans commentaire.

{"format":"recettes-1","titre":"","categorie":"","personnes":4,"difficulte":"Facile","cout":"€","preparation":0,"cuisson":0,"repos":0,"source":"",
"ingredients":[{"id":"i1","nom":"œuf","pluriel":"œufs","quantite":5,"unite":"","indivisible":true,"grammes":275,"calories":390,"proteines":34,"lipides":27,"glucides":2}],
"etapes":[{"texte":"Fouette {1}.","minutes":3,"usages":[{"ingredient":"i1","part":0.6}]},
{"texte":"Monte {1} en neige.","minutes":5,"usages":[{"ingredient":"i1","part":0.4,"libelle":"blanc","libelles":"blancs"}]}]}

Règles :
- N'invente rien : si une information manque et ne s'estime pas, mets null. Si tu ne peux pas lire le lien ou la photo, dis-le au lieu de répondre en JSON.
- Plusieurs photos ou textes montrent une seule et même recette : lis tout avant de répondre. Ignore les publicités, les menus et les boutons.
- Recopie quantités, durées et températures exactement comme dans la source. Avant de répondre, relis-la : aucun ingrédient ni aucune étape ne doit manquer.
- personnes : si le nombre n'est pas indiqué, divise le coût de la recette par le coût d'une portion, ou le poids total par le poids d'une portion. Sinon, mets null. Pour une boisson ou un cocktail sans nombre indiqué, mets toujours null : l'app compte les verres.
- categorie : une seule parmi {CATEGORIES}.
- difficulte : Facile, Moyen ou Difficile. cout : €, €€ ou €€€, estimé pour une personne.
- preparation (temps où l'on travaille), cuisson, repos, minutes : en minutes.
- unite : g, kg, ml, cl, dl, l, c. à s., c. à c., pincée, sachet, tranche, ou "" si l'ingrédient se compte. quantite : null pour « à volonté ».
- pluriel : le mot placé après la quantité et l'unité, comme dans « 600 g de tomates ». Pour ce qui ne se compte pas, garde le singulier : « 70 cl de rhum », « 200 g de farine ».
- indivisible : true pour ce qui ne se coupe pas, comme les œufs.
- grammes, calories, proteines, lipides, glucides : estimés pour toute la quantité de l'ingrédient. Si la source donne les valeurs par portion, ajuste tes estimations pour que leur total par personne y corresponde.
- Dans texte, n'écris jamais une quantité d'ingrédient : mets {1}, {2}… qui renvoient aux usages de l'étape, dans l'ordre. L'app écrit à la place « 200 g de sucre » ou « 3 œufs ». Les durées et températures restent dans le texte.
- part : fraction de l'ingrédient utilisée à cette étape. Les parts d'un ingrédient font 1 au total.
- libelle et libelles : seulement si l'étape n'en utilise qu'une partie nommée autrement (blancs, jaunes, zestes).
- Si les mêmes œufs sont séparés, avec les jaunes dans une étape et les blancs dans une autre, crée un ingrédient pour chaque partie : « jaune d'œuf » et « blanc d'œuf », chacun avec sa quantité.
- source : le lien, ou le titre du livre.
- Écris des étapes courtes, à l'impératif, en français.`

export const buildRequest = (categories: string[]): string => REQUEST.replace('{CATEGORIES}', categories.join(', '))

export function buildFixRequest(issues: Issue[], reply: string): string {
  return `Corrige ces points dans la recette ci-dessous, puis renvoie tout le JSON, au même format et sans commentaire :
${issues.map(i => `- ${i.message}`).join('\n')}

${reply}`
}

// ---------- Lecture ----------

type Raw = Record<string, unknown>
const asObject = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : {})
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const asText = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

const GLYPHS: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4' }

/** Accepte 0.5, "0,5", "1 500", "1/2", "1 1/2", "1½" et "50 %". */
export function asNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null
  if (typeof v !== 'string') return null
  const text = v.replace(/[½⅓⅔¼¾]/g, c => ` ${GLYPHS[c]}`).replace(/\s+/g, ' ').trim().replace(/(\d) (?=\d{3}(?!\d|\/))/g, '$1').replace(',', '.')
  const m = text.match(/^(?:(\d+) (?=\d+ ?\/))?(\d+(?:\.\d+)?)(?: ?\/ ?(\d+))? ?(%?)/)
  if (!m) return null
  const n = Number(m[1] ?? 0) + Number(m[2]) / Number(m[3] ?? 1)
  return Number.isFinite(n) ? (m[4] ? n / 100 : n) : null
}

function oneOf<T extends string>(v: unknown, values: readonly T[]): T | null {
  return values.find(x => normalize(x) === normalize(asText(v))) ?? null
}

export const DIFFICULTIES: readonly Difficulty[] = ['Facile', 'Moyen', 'Difficile']
export const COSTS: readonly Cost[] = ['€', '€€', '€€€']

const UNITS: [RegExp, string][] = [
  [/^(g|gr|grammes?)$/, 'g'], [/^(kg|kilos?|kilogrammes?)$/, 'kg'], [/^(ml|millilitres?)$/, 'ml'], [/^(cl|centilitres?)$/, 'cl'], [/^(dl|decilitres?)$/, 'dl'], [/^(l|litres?)$/, 'l'],
  [/^(cas|cs|c(uil(l(eres?)?)?)?\.? ?a\.? ?s(oupe)?\.?)$/, 'c. à s.'], [/^(cac|cc|c(uil(l(eres?)?)?)?\.? ?a\.? ?c(afe)?\.?)$/, 'c. à c.'],
  [/^(pieces?|unites?)$/, ''],
]
export function asUnit(v: unknown): string {
  const text = asText(v), plain = normalize(text)
  const known = UNITS.find(([pattern]) => pattern.test(plain))
  return known ? known[1] : text.replace(/s$/, '')
}

/** Le premier objet qui porte un titre, où qu'il soit dans la réponse. */
function findRecipe(v: unknown, depth = 0): Raw | null {
  if (!v || typeof v !== 'object' || depth > 2) return null
  if (!Array.isArray(v) && 'titre' in v) return v as Raw
  for (const inner of Object.values(v)) {
    const found = findRecipe(inner, depth + 1)
    if (found) return found
  }
  return null
}

/** L'objet JSON qui commence en `start`, en sautant les accolades placées dans les chaînes. */
function objectAt(text: string, start: number): string | null {
  let depth = 0, inString = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (inString) {
      if (c === '\\') i++
      else if (c === '"') inString = false
    } else if (c === '"') inString = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1)
  }
  return null
}

const QUOTE = /["“”„‟«»＂]/
/** Ce qui suit une chaîne terminée : la fin d'un bloc, ou une virgule ou un deux-points et une autre valeur. */
const AFTER_STRING = /^\s*(?:[}\]]|[,:]\s*(?:["“”„‟«»＂{[\d-]|null|true|false))/

/**
 * Le même objet, quand le téléphone ou l'IA a remplacé les guillemets droits par des “ ” ou des « ».
 * Un guillemet au milieu d'une phrase reste du texte.
 */
function repairedAt(text: string, start: number): string | null {
  let depth = 0, inString = false, out = ''
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (inString) {
      if (c === '\\') out += QUOTE.test(text[++i] ?? '') ? '\\"' : c + (text[i] ?? '')
      else if (c === '\n') out += '\\n'
      else if (!QUOTE.test(c)) out += c
      else if (AFTER_STRING.test(text.slice(i + 1, i + 200))) { inString = false; out = `${out.trimEnd()}"` }
      else out += c === '"' ? '\\"' : c
    } else if (QUOTE.test(c)) {
      inString = true
      out += '"'
      // « format » : l'espace après le guillemet n'appartient pas au nom.
      while (/\s/.test(text[i + 1] ?? '')) i++
    } else {
      out += /\s/.test(c) ? ' ' : c
      if (c === '{') depth++
      else if (c === '}' && --depth === 0) return out
    }
  }
  return null
}

const extract = (text: string): Raw | null => extractWith(objectAt, text) ?? extractWith(repairedAt, text)

function extractWith(read: typeof objectAt, text: string): Raw | null {
  for (let i = text.indexOf('{'); i >= 0; i = text.indexOf('{', i + 1)) {
    const json = read(text, i)
    if (!json?.includes('"titre"')) continue
    try {
      const found = findRecipe(JSON.parse(json))
      if (found) return found
    } catch { /* Des accolades dans la phrase qui entoure le JSON : on cherche plus loin. */ }
  }
  return null
}

// ---------- Boissons ----------

const DRINK = /\b(boissons?|cocktails?|mocktails?|punchs?|sangrias?)\b/
const GLASS = 150
const MILLILITRES: Record<string, number> = { ml: 1, cl: 10, dl: 100, l: 1000, 'c. à s.': 15, 'c. à c.': 5, bouteille: 750 }

/** Les verres qu'on remplit, pour qui n'a pas donné de nombre de personnes : le volume total divisé par 15 cl. `cl` : la part de chacun. */
export interface Glasses { count: number; cl: number }
function countGlasses(ingredients: Ingredient[]): Glasses | null {
  const total = ingredients.reduce((sum, i) => sum + (i.qty ?? 0) * (MILLILITRES[i.unit] ?? 0), 0)
  if (!total) return null
  const count = Math.min(MAX_SERVINGS, Math.max(1, Math.round(total / GLASS)))
  return { count, cl: Math.round(total / count / 10) }
}

/** L'étape d'une boisson froide dont la recette n'est qu'une liste : les liquides d'abord, puis le reste. */
function mixStep(ingredients: Ingredient[], servings: number): Step | null {
  const poured = ingredients.filter(i => i.qty && MILLILITRES[i.unit]), added = ingredients.filter(i => !poured.includes(i))
  if (!poured.length) return null
  const marks = (list: Ingredient[], from: number) => list.map((_, i) => `{${from + i + 1}}`).join(', ').replace(/, ([^,]*)$/, ' et $1')
  return {
    id: crypto.randomUUID(), minutes: null, photos: [],
    text: `Verse ${marks(poured, 0)} dans un grand ${servings === 1 ? 'verre' : 'récipient'}.${added.length ? ` Ajoute aussi : ${marks(added, poured.length)}.` : ''} Mélange.`,
    uses: [...poured, ...added].map(i => ({ ing: i.id, share: 1 })),
  }
}

/** Une quantité que l'app n'a pas su lire : `said` est ce que disait la réponse. */
export interface Unread { ing: string; said: string }
const FREELY = /volonte|gout|besoin|^q\.? ?s/

/** `mixed` : le texte de l'étape écrite par l'app, quand la réponse n'en avait aucune. */
export function readReply(text: string, categories: Category[]): { recipe: Recipe; unread: Unread[]; glasses: Glasses | null; mixed: string | null; error?: undefined } | { recipe?: undefined; error: string } {
  const raw = extract(text)
  if (!raw) {
    return { error: /["“”„‟«»＂]\s*titre\s*["“”„‟«»＂]/.test(text)
      ? 'La réponse est incomplète. Copie-la en entier, ou demande à l’IA de renvoyer tout le JSON.'
      : 'Aucune recette dans ce texte. Si l’IA n’a pas pu lire le lien ou la photo, colle le texte de la page dans ta demande.' }
  }

  const ids = new Map<string, string>(), unread: Unread[] = []
  const ingredients: Ingredient[] = asList(raw.ingredients).map(asObject).map(i => {
    const id = crypto.randomUUID(), name = asText(i.nom) || asText(i.pluriel)
    ids.set(asText(i.id), id)
    const said = asText(i.quantite)
    if (said && asNumber(i.quantite) === null && !FREELY.test(normalize(said))) unread.push({ ing: id, said })
    return {
      id, name, plural: asText(i.pluriel) || name,
      qty: asNumber(i.quantite) || null, unit: asUnit(i.unite), whole: i.indivisible === true,
      grams: asNumber(i.grammes), kcal: asNumber(i.calories), protein: asNumber(i.proteines), fat: asNumber(i.lipides), carbs: asNumber(i.glucides),
    }
  })

  const steps: Step[] = asList(raw.etapes).map(asObject).map(s => ({
    id: crypto.randomUUID(), text: asText(s.texte), minutes: asNumber(s.minutes) || null, photos: [],
    uses: asList(s.usages).map(asObject).map(u => {
      const label = asText(u.libelle), labelPlural = asText(u.libelles)
      return {
        ing: ids.get(asText(u.ingredient)) ?? '', share: asNumber(u.part) ?? NaN,
        ...(label && { label, labelPlural: labelPlural || label }),
      }
    }),
  }))
  for (const { id } of ingredients) settleShares(steps.flatMap(s => s.uses).filter(u => u.ing === id))
  for (const use of steps.flatMap(s => s.uses)) if (Number.isNaN(use.share)) use.share = 0

  const rawTags = asList(raw.tags ?? raw.etiquettes).map(asText).filter(Boolean)
  const tags = [...new Map(rawTags.map(t => [normalize(t), t])).values()]

  const said = Math.round(asNumber(raw.personnes) ?? 0)
  const drink = DRINK.test(normalize(`${asText(raw.categorie)} ${asText(raw.titre)}`))
  const glasses = drink && !said ? countGlasses(ingredients) : null
  // Une boisson chaude demande plus qu'un mélange : l'étape reste à écrire.
  const mix = drink && !steps.some(s => s.text) && !asNumber(raw.cuisson) ? mixStep(ingredients, glasses?.count ?? said) : null

  return { unread, glasses, mixed: mix?.text ?? null, recipe: {
    id: crypto.randomUUID(),
    title: asText(raw.titre),
    category: findCategory(asText(raw.categorie), categories),
    servings: glasses?.count ?? said,
    difficulty: oneOf(raw.difficulte, DIFFICULTIES), cost: oneOf(raw.cout, COSTS),
    prep: asNumber(raw.preparation), cook: asNumber(raw.cuisson), rest: asNumber(raw.repos),
    source: asText(raw.source), ingredients, steps: mix ? [mix] : steps, photos: [],
    ...(tags.length > 0 && { tags }),
  } }
}

/** La recette au format de l'IA, telle que corrigée à l'écran. */
export function writeReply(recipe: Recipe, categories: Category[]): string {
  const ids = new Map(recipe.ingredients.map((i, n) => [i.id, `i${n + 1}`]))
  return JSON.stringify({
    format: 'recettes-1', titre: recipe.title, categorie: categories.find(c => c.id === recipe.category)?.name ?? '', personnes: recipe.servings || null,
    difficulte: recipe.difficulty, cout: recipe.cost, preparation: recipe.prep, cuisson: recipe.cook, repos: recipe.rest, source: recipe.source,
    ...(recipe.tags?.length && { tags: recipe.tags }),
    ingredients: recipe.ingredients.map(i => ({
      id: ids.get(i.id), nom: i.name, pluriel: i.plural, quantite: i.qty, unite: i.unit, indivisible: i.whole,
      grammes: i.grams, calories: i.kcal, proteines: i.protein, lipides: i.fat, glucides: i.carbs,
    })),
    etapes: recipe.steps.map(s => ({
      texte: s.text, minutes: s.minutes,
      usages: s.uses.map(u => ({ ingredient: ids.get(u.ing) ?? '', part: u.share, ...(u.label && { libelle: u.label, libelles: u.labelPlural }) })),
    })),
  }, null, 1)
}

/** Trois fois 0,33 veut dire trois tiers ; une part oubliée veut dire tout, si l'ingrédient ne sert qu'une fois. */
function settleShares(uses: { share: number }[]) {
  if (uses.length === 1 && Number.isNaN(uses[0].share)) uses[0].share = 1
  const sum = uses.reduce((total, u) => total + u.share, 0)
  if (Math.abs(sum - 1) <= SHARE_MARGIN) for (const u of uses) u.share /= sum
}
const SHARE_MARGIN = 0.0201

const singular = (s: string) => normalize(s).replace(/s\b/g, '')
const findCategory = (name: string, categories: Category[]) => categories.find(c => singular(c.name) === singular(name))?.id ?? ''

// ---------- Contrôle ----------

/** `block` empêche d'enregistrer. `field` désigne le champ, par exemple « steps.2.text ». */
export interface Issue { level: 'block' | 'warn'; field: string; message: string }

const QUANTITY = /\d\s*(?:g|gr|grammes?|kg|ml|cl|dl|l|litres?|c\. ?à ?[sc]|cuill\p{L}*|pincées?|sachets?|tranches?)(?![\p{L}’'])/iu

function hardQuantity(text: string, ingredients: Ingredient[]): boolean {
  const bare = text.replace(/\{\d+\}/g, ' ')
  if (QUANTITY.test(bare)) return true
  const names = new Set(ingredients.flatMap(i => [i.name, i.plural]).map(n => singular(n).split(' ')[0]).filter(Boolean))
  return [...bare.matchAll(/\d\s+(\p{L}+)/gu)].some(m => names.has(singular(m[1])))
}

export function check(recipe: Recipe): Issue[] {
  const issues: Issue[] = []
  const block = (field: string, message: string) => issues.push({ level: 'block', field, message })
  const warn = (field: string, message: string) => issues.push({ level: 'warn', field, message })

  if (!recipe.title.trim()) block('title', 'Titre manquant')
  if (!recipe.category) block('category', 'Catégorie à choisir')
  if (!(recipe.servings >= 1)) block('servings', 'Nombre de personnes manquant')
  if (!recipe.difficulty) warn('difficulty', 'Difficulté manquante')
  if (!recipe.cost) warn('cost', 'Coût manquant')
  if (recipe.prep === null) warn('prep', 'Temps de préparation manquant')
  if (recipe.cook === null) warn('cook', 'Temps de cuisson manquant')
  if (recipe.rest === null) warn('rest', 'Temps de repos manquant')
  if (!recipe.ingredients.length) block('ingredients', 'Aucun ingrédient')
  if (!recipe.steps.length) block('steps', 'Aucune étape')

  recipe.ingredients.forEach((ing, i) => {
    const name = ing.plural || ing.name || `Ingrédient ${i + 1}`
    if (!ing.name.trim()) block(`ingredients.${i}.name`, `Ingrédient ${i + 1} : nom manquant`)
    const uses = recipe.steps.flatMap(s => s.uses).filter(u => u.ing === ing.id), shares = uses.map(u => u.share)
    const labels = new Set(uses.map(u => u.labelPlural || u.label).filter(Boolean))
    if (labels.size > 1) warn(`ingredients.${i}.share`, `${name} : plusieurs étapes en prennent des parties différentes (${[...labels].join(', ')}). Si elles viennent des mêmes ${name}, fais-en des ingrédients séparés, sinon les quantités seront fausses`)
    if (!shares.length) {
      if (recipe.steps.length) warn(`ingredients.${i}.unused`, `${name} : n’apparaît dans aucune étape`)
    } else if (ing.qty !== null) {
      const sum = shares.reduce((a, b) => a + b, 0)
      if (Math.abs(sum - 1) > 0.001) block(`ingredients.${i}.share`, `${name} : les étapes en utilisent ${Math.round(sum * 100)} % au lieu de 100 %`)
    }
    if (ing.qty !== null && [ing.grams, ing.kcal, ing.protein, ing.fat, ing.carbs].includes(null)) {
      warn(`ingredients.${i}.grams`, `${name} : poids ou valeurs nutritives manquants, utiles pour Manger`)
    }
  })

  recipe.steps.forEach((step, i) => {
    const known = new Set(recipe.ingredients.map(x => x.id))
    if (!step.text.trim()) block(`steps.${i}.text`, `Étape ${i + 1} : texte manquant`)
    if (step.uses.some(u => !known.has(u.ing))) block(`steps.${i}.uses`, `Étape ${i + 1} : utilise un ingrédient absent de la liste`)
    const marks = [...step.text.matchAll(/\{(\d+)\}/g)].map(m => Number(m[1]))
    if (marks.some(n => n < 1 || n > step.uses.length)) block(`steps.${i}.text`, `Étape ${i + 1} : un repère de quantité ne correspond à aucun ingrédient`)
    else if (hardQuantity(step.text, recipe.ingredients)) warn(`steps.${i}.text`, `Étape ${i + 1} : une quantité écrite dans le texte ne s’adaptera pas au nombre de personnes`)
  })
  return issues
}
