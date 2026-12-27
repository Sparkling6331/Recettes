import { db, type RecettesDb } from './db.ts'
import type { Deleted, SyncRow, SyncTable } from './sync/merge.ts'
import { fromBase64, takePhoto, toBase64 } from './sync/photos.ts'
import type { Category, Note, Recipe } from './types.ts'

export interface Backup {
  app: 'recettes-backup'
  version: 1
  exportedAt: string
  recipes: Recipe[]
  notes: Note[]
  categories: Category[]
  photos: Record<string, string>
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

/** Tout le livre, avec toutes les photos citées : celles qui ne sont pas sur l'appareil viennent du Drive. Voir `missingPhotos`. */
export async function exportBackup(base: RecettesDb = db, onPhoto: (done: number, total: number) => void = () => {}, take = (id: string) => takePhoto(id, base)): Promise<Backup> {
  const [recipes, notes, categories] = await Promise.all([base.recipes.toArray(), base.notes.toArray(), base.categories.toArray()])
  const photos: Record<string, string> = {}, ids = cited(recipes)
  let next = 0, done = 0, failures = 0
  async function work() {
    while (next < ids.length) {
      const id = ids[next++], local = await base.photos.get(id)
      const data = local?.data ?? (failures < GIVE_UP ? await take(id).catch(() => null) : null)
      if (data) photos[id] = toBase64(data)
      if (!local) failures = data ? 0 : failures + 1
      onPhoto(++done, ids.length)
    }
  }
  await Promise.all([work(), work(), work(), work()])
  return { app: 'recettes-backup', version: 1, exportedAt: new Date().toISOString(), recipes, notes, categories, photos }
}

/** Le nombre de photos citées que la sauvegarde n'a pas. */
export const missingPhotos = (backup: Backup) => cited(backup.recipes).filter(id => !backup.photos[id]).length

export const backupFile = (backup: Backup) =>
  new File([JSON.stringify(backup)], `recettes-sauvegarde-${backup.exportedAt.slice(0, 10)}.json`, { type: 'application/json' })

export function parseBackup(text: string): Backup {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('Ce fichier n’est pas une sauvegarde Recettes valide.') }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Ce fichier n’est pas une sauvegarde Recettes valide.')
  const data = raw as Record<string, unknown>
  if (data.app !== 'recettes-backup' || data.version !== 1) {
    throw new Error('Format de sauvegarde non reconnu. Choisis un fichier exporté depuis Recettes.')
  }
  if (!Array.isArray(data.recipes) || !Array.isArray(data.notes) || !Array.isArray(data.categories)) {
    throw new Error('La sauvegarde est incomplète ou abîmée.')
  }
  const photos = data.photos && typeof data.photos === 'object' && !Array.isArray(data.photos)
    ? data.photos as Record<string, string>
    : {}
  return {
    app: 'recettes-backup',
    version: 1,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
    recipes: data.recipes as Recipe[],
    notes: data.notes as Note[],
    categories: data.categories as Category[],
    photos,
  }
}

/** Fusionne une sauvegarde dans la base locale : ajoute ce qui manque, même supprimé depuis, et met à jour ce qui est plus récent. */
export async function importBackup(backup: Backup, base: RecettesDb = db): Promise<ImportSummary> {
  const summary: ImportSummary = { recipes: 0, notes: 0, categories: 0, photos: 0 }
  await base.transaction('rw', [base.recipes, base.notes, base.categories, base.photos, base.syncMeta], async () => {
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
    for (const [id, b64] of Object.entries(backup.photos)) {
      if (typeof b64 !== 'string' || !b64) continue
      const existing = await base.photos.get(id)
      if (!existing) {
        await base.photos.put({ id, data: fromBase64(b64), queued: 1 })
        summary.photos++
      }
    }
  })
  return summary
}
