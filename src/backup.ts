import { db, type RecettesDb } from './db.ts'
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
  return { recipes: data.recipes as Recipe[], notes: data.notes as Note[], categories: data.categories as Category[], photos: data.photos && typeof data.photos === 'object' ? data.photos : {} }
}

/** Fusionne une sauvegarde dans la base locale : ajoute ce qui manque, même supprimé depuis, et met à jour ce qui est plus récent. */
export async function importBackup(backup: Backup, base: RecettesDb = db): Promise<ImportSummary> {
  const summary: ImportSummary = { recipes: 0, notes: 0, categories: 0, photos: 0 }
  // Les photos d'abord, une par une : une recette importée trouve ainsi toujours les siennes.
  const here = new Set(await base.photos.toCollection().primaryKeys())
  for (const [id, read] of backup.photos) {
    if (here.has(id)) continue
    const data = await read().catch(() => null)
    if (!data?.byteLength) continue
    await base.photos.put({ id, data, queued: 1 })
    summary.photos++
  }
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
        if (!existing) summary.categories++
      }
    }
    for (const r of backup.recipes) {
      if (!r?.id || typeof r.title !== 'string') continue
      const existing = await base.recipes.get(r.id)
      if (!existing || (r.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        await base.recipes.put(existing ? r : revived('recipes', r))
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
