import { db, type RecettesDb } from './db.ts'
import { fromBase64, toBase64 } from './sync/photos.ts'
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

/** Exporte tout le livre local (recettes, notes, catégories et photos présentes sur l'appareil). */
export async function exportBackup(base: RecettesDb = db): Promise<Backup> {
  const [recipes, notes, categories, storedPhotos] = await Promise.all([
    base.recipes.toArray(),
    base.notes.toArray(),
    base.categories.toArray(),
    base.photos.toArray(),
  ])
  const cited = new Set(recipes.flatMap(r => [...r.photos, ...r.steps.flatMap(s => s.photos)]))
  const photos: Record<string, string> = {}
  for (const photo of storedPhotos) {
    if (cited.has(photo.id)) photos[photo.id] = toBase64(photo.data)
  }
  return {
    app: 'recettes-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    recipes,
    notes,
    categories,
    photos,
  }
}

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

/** Fusionne une sauvegarde dans la base locale : ajoute ce qui manque et met à jour ce qui est plus récent. */
export async function importBackup(backup: Backup, base: RecettesDb = db): Promise<ImportSummary> {
  const summary: ImportSummary = { recipes: 0, notes: 0, categories: 0, photos: 0 }
  await base.transaction('rw', [base.recipes, base.notes, base.categories, base.photos], async () => {
    for (const c of backup.categories) {
      if (!c?.id || typeof c.name !== 'string') continue
      const existing = await base.categories.get(c.id)
      if (!existing || (c.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        await base.categories.put(c)
        if (!existing) summary.categories++
      }
    }
    for (const r of backup.recipes) {
      if (!r?.id || typeof r.title !== 'string') continue
      const existing = await base.recipes.get(r.id)
      if (!existing || (r.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        await base.recipes.put(r)
        summary.recipes++
      }
    }
    for (const n of backup.notes) {
      if (!n?.id || !n.recipeId || typeof n.text !== 'string') continue
      const existing = await base.notes.get(n.id)
      if (!existing || (n.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        await base.notes.put(n)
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

export async function downloadBackup(base: RecettesDb = db): Promise<number> {
  const backup = await exportBackup(base)
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const date = new Date().toISOString().slice(0, 10)
  const link = document.createElement('a')
  link.href = url
  link.download = `recettes-sauvegarde-${date}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return backup.recipes.filter(r => r.deletedAt === undefined).length
}
