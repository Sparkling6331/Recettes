import { db } from './db.ts'

/** Les saisies en cours, gardées à chaque changement : le téléphone peut fermer l'app pendant qu'on est dans celle de l'IA. */
export async function saveDraft(key: string, value: unknown, base = db): Promise<void> {
  await base.local.put({ key: `draft:${key}`, value })
}

export async function loadDraft<T>(key: string, base = db): Promise<T | null> {
  return ((await base.local.get(`draft:${key}`))?.value as T | undefined) ?? null
}

export async function clearDraft(key: string, base = db): Promise<void> {
  await base.local.delete(`draft:${key}`)
}

/** Efface les photos ajoutées à un brouillon abandonné : plus rien ne les cite. */
export async function cleanPhotos(base = db): Promise<void> {
  await base.transaction('rw', base.photos, base.recipes, base.local, async () => {
    const cited = JSON.stringify([await base.recipes.toArray(), await base.local.toArray()])
    await base.photos.where('queued').equals(1).filter(p => !cited.includes(p.id)).delete()
  })
}
