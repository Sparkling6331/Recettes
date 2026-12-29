import { remember } from './history.ts'
import { db, type RecettesDb } from './db.ts'
import { mergeMarks, canonical } from './sync/merge.ts'
import type { Deleted, SyncRow, SyncTable } from './sync/merge.ts'
import { fromBase64, takePhoto } from './sync/photos.ts'
import { normalize } from './text.ts'
import type { Category, Note, Recipe } from './types.ts'
import { createZip, openZip } from './zip.ts'

/** Le livre relu d'un fichier. Chaque photo est lue seule, au moment de l'enregistrer. */
export interface Backup {
  recipes: Recipe[]
  notes: Note[]
  categories: Category[]
  photos: Map<string, () => Promise<ArrayBuffer>>
}

export interface ImportSummary {
  missing?: number
  recipes: number
  notes: number
  categories: number
  photos: number
}

const cited = (recipes: Recipe[]) => [...new Set(recipes.flatMap(r => [...r.photos, ...r.steps.flatMap(s => s.photos)]))]

/** Après tant d'échecs de suite, le Drive est injoignable : inutile d'attendre pour chaque photo. */
const GIVE_UP = 4

const BOOK = 'recettes.json'
const folder = (title: string) => normalize(title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'recette'

/** `missing` : les photos citées que la sauvegarde n'a pas. */
export interface Exported { file: File; recipes: number; photos: number; missing: number }

/**
 * Tout le livre dans un ZIP : `recettes.json`, et un petit fichier par photo, « photos/tarte-au-citron/<id>.jpg ».
 * Les photos absentes de l'appareil viennent du Drive.
 */
export async function exportBackup(base: RecettesDb = db, onPhoto: (done: number, total: number) => void = () => {}, take = (id: string) => takePhoto(id, base)): Promise<Exported> {
  const [recipes, notes, categories] = await Promise.all([base.recipes.toArray(), base.notes.toArray(), base.categories.toArray()])
  const zip = createZip(), ids = cited(recipes), exportedAt = new Date().toISOString()
  zip.add(BOOK, new TextEncoder().encode(JSON.stringify({ app: 'recettes-backup', version: 2, exportedAt, recipes, notes, categories })).buffer)
  const owner = new Map(recipes.flatMap(r => cited([r]).map(id => [id, folder(r.title)])))
  let next = 0, done = 0, failures = 0, photos = 0
  async function work() {
    while (next < ids.length) {
      const id = ids[next++], local = await base.photos.get(id)
      const data = local?.data ?? (failures < GIVE_UP ? await take(id).catch(() => null) : null)
      if (data) {
        zip.add(`photos/${owner.get(id)}/${id}.jpg`, data)
        photos++
      }
      if (!local) failures = data ? 0 : failures + 1
      onPhoto(++done, ids.length)
    }
  }
  await Promise.all([work(), work(), work(), work()])
  return { file: zip.file(`recettes-sauvegarde-${exportedAt.slice(0, 10)}.zip`), recipes: recipes.filter(r => r.deletedAt === undefined).length, photos, missing: ids.length - photos }
}

/** Relit une sauvegarde : un ZIP, ou le fichier JSON unique d'avant la version 1.8.6. */
export async function openBackup(file: Blob): Promise<Backup> {
  const start = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  if (start[0] !== 0x50 || start[1] !== 0x4b) {
    const { photos, ...book } = readBook(await file.text())
    return { ...book, photos: new Map(Object.entries(photos).filter(([, data]) => typeof data === 'string' && data).map(([id, data]) => [id, async () => fromBase64(data as string)])) }
  }
  let entries
  try { entries = await openZip(file) } catch { throw new Error('La sauvegarde est incomplète ou abîmée.') }
  // Un ZIP refait à la main peut tout ranger dans un dossier de plus. macOS y ajoute des copies « ._ ».
  const files = [...entries].map(([path, read]) => ({ name: path.split('/').pop()!, read })).filter(f => f.name && !f.name.startsWith('._'))
  const book = files.find(f => f.name === BOOK)
  if (!book) throw new Error(INVALID)
  const text = await book.read().then(data => new TextDecoder().decode(data), () => { throw new Error('La sauvegarde est incomplète ou abîmée.') })
  return { ...readBook(text), photos: new Map(files.filter(f => f.name.endsWith('.jpg')).map(f => [f.name.slice(0, -4), f.read])) }
}

const INVALID = 'Ce fichier n’est pas une sauvegarde Recettes valide.'

function readBook(text: string): Omit<Backup, 'photos'> & { photos: object } {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error(INVALID) }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(INVALID)
  const data = raw as Record<string, unknown>
  if (data.app !== 'recettes-backup' || (data.version !== 1 && data.version !== 2)) {
    throw new Error('Format de sauvegarde non reconnu. Choisis un fichier exporté depuis Recettes.')
  }
  if (!Array.isArray(data.recipes) || !Array.isArray(data.notes) || !Array.isArray(data.categories)) {
    throw new Error('La sauvegarde est incomplète ou abîmée.')
  }
  validateBook(data.recipes, data.notes, data.categories)
  return { recipes: data.recipes as Recipe[], notes: data.notes as Note[], categories: data.categories as Category[], photos: data.photos && typeof data.photos === 'object' ? data.photos : {} }
}

/** Fusionne une sauvegarde dans la base locale : ajoute ce qui manque, même supprimé depuis, et met à jour ce qui est plus récent. */
export async function importBackup(backup: Backup, base: RecettesDb = db): Promise<ImportSummary> {
  validateBook(backup.recipes, backup.notes, backup.categories)
  const summary: ImportSummary = { recipes: 0, notes: 0, categories: 0, photos: 0 }
  // Les photos d'abord, une par une : une recette importée trouve ainsi toujours les siennes.
  const here = new Set(await base.photos.toCollection().primaryKeys())
  const missing = new Set(cited(backup.recipes).filter(id => !here.has(id)))
  for (const [id, read] of backup.photos) {
    if (here.has(id)) continue
    const data = await read().catch(() => null)
    if (!data?.byteLength) continue
    await base.photos.put({ id, data, queued: 1 })
    missing.delete(id)
    summary.photos++
  }
  if (missing.size) summary.missing = missing.size
  await base.transaction('rw', [base.recipes, base.notes, base.categories, base.syncMeta], async () => {
    const deleted = (await base.syncMeta.get('deleted'))?.value as Deleted | undefined
    // Plus récent que sa suppression : sinon la prochaine synchronisation l'effacerait de nouveau.
    const revived = <T extends SyncRow>(table: SyncTable, row: T): T => {
      const at = deleted?.[table]?.[row.id]
      return at !== undefined && at >= (row.updatedAt ?? 0) ? { ...row, updatedAt: at + 1 } : row
    }
    for (const c of backup.categories) {
      if (!c?.id || typeof c.name !== 'string') continue
      const existing = await base.categories.get(c.id)
      if (!existing || (c.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        await base.categories.put(existing ? c : revived('categories', c))
        summary.categories++
      }
    }
    for (const r of backup.recipes) {
      if (!r?.id || typeof r.title !== 'string') continue
      const existing = await base.recipes.get(r.id)
      const next = !existing ? revived('recipes', r)
        : (r.updatedAt ?? 0) > (existing.updatedAt ?? 0) ? mergeMarks(r, existing) : mergeMarks(existing, r)
      if (!existing || canonical(next) !== canonical(existing)) {
        if (existing) await remember(base, existing, next)
        await base.recipes.put(next)
        summary.recipes++
      }
    }
    for (const n of backup.notes) {
      if (!n?.id || !n.recipeId || typeof n.text !== 'string') continue
      const existing = await base.notes.get(n.id)
      if (!existing || (n.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        await base.notes.put(existing ? n : revived('notes', n))
        summary.notes++
      }
    }
  })
  return summary
}

function validateBook(recipes: Recipe[], notes: Note[], categories: Category[]) {
  const str = (x: unknown) => typeof x === 'string'
  const id = (x: unknown) => typeof x === 'string' && !!x.trim()
  const ids = (xs: unknown) => Array.isArray(xs) && xs.every(id) && new Set(xs).size === xs.length
  const num = (x: unknown) => x == null || (typeof x === 'number' && Number.isFinite(x) && x >= 0)
  for (const rows of [recipes, notes, categories]) {
    if (!ids(rows.map(x => x?.id)) || rows.some(x => !num(x.updatedAt))) throw new Error(INVALID)
  }
  for (const r of recipes) {
    if (!id(r.title) || !str(r.category) || !str(r.source) || !Number.isFinite(r.servings) || r.servings <= 0 ||
      ![r.prep,r.cook,r.rest,r.deletedAt,r.favoriteAt,r.cookedCount,r.lastCookedAt].every(num) ||
      (r.favorite !== undefined && typeof r.favorite !== 'boolean') ||
      ![null,'Facile','Moyen','Difficile'].includes(r.difficulty) || ![null,'€','€€','€€€'].includes(r.cost) ||
      !ids(r.photos) || (r.tags !== undefined && !ids(r.tags)) || (r.cookingEvents !== undefined && !ids(r.cookingEvents)) ||
      !Array.isArray(r.ingredients) || !ids(r.ingredients.map(i => i?.id)) ||
      !r.ingredients.every(i => id(i.name) && str(i.unit) && str(i.plural) && typeof i.whole === 'boolean' &&
        (i.qty === null || Number.isFinite(i.qty)) && [i.qty,i.grams,i.kcal,i.protein,i.fat,i.carbs].every(num)) ||
      !Array.isArray(r.steps) || !ids(r.steps.map(s => s?.id)) ||
      !r.steps.every(s => str(s.text) && num(s.minutes) && ids(s.photos) && Array.isArray(s.uses) &&
        s.uses.every(u => r.ingredients.some(i => i.id === u?.ing) && Number.isFinite(u.share) && u.share >= 0 &&
          [u.label,u.labelPlural].every(x => x === undefined || str(x))))) {
      throw new Error('Recette incomplète ou abîmée — ' + (str(r.title) ? r.title : r.id))
    }
  }
  if (notes.some(n => !id(n.recipeId) || !(n.stepId === null || id(n.stepId)) || !str(n.text) || !str(n.author) || !Number.isFinite(n.createdAt)) ||
    categories.some(c => !id(c.name) || !Number.isFinite(c.order))) throw new Error(INVALID)
}
