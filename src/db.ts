import Dexie, { type Table, type Transaction } from 'dexie'
import { SYNC_TABLES, type SyncRow } from './sync/merge.ts'
import type { Category, Note, Recipe } from './types.ts'

/** Les transactions qui appliquent les données reçues : elles ne comptent pas comme des modifications d'ici. */
export const fromSync = new WeakSet<Transaction>()

/** `queued` : 1 tant que la photo n'est pas dans le Drive. */
export interface Photo { id: string; data: ArrayBuffer; queued: 0 | 1 }

/** Date 0 : fournies avec l'app, donc jamais envoyées tant que personne ne les modifie. */
export const seedCategories = (): Category[] => [
  ['apero', 'Apéro'], ['entrees', 'Entrées'], ['plats', 'Plats'], ['accompagnements', 'Accompagnements'],
  ['desserts', 'Desserts'], ['petit-dejeuner', 'Petit-déjeuner'], ['sauces', 'Sauces'], ['boissons', 'Boissons'],
].map(([id, name], order) => ({ id, name, order, updatedAt: 0 }))

export class RecettesDb extends Dexie {
  recipes!: Table<Recipe, string>
  notes!: Table<Note, string>
  categories!: Table<Category, string>
  photos!: Table<Photo, string>
  /** Propre à l'appareil : brouillons, minuteurs, prénom. */
  local!: Table<{ key: string; value: unknown }, string>
  syncMeta!: Table<{ key: string; value: unknown }, string>
  private listeners = new Set<() => void>()

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      recipes: 'id', notes: 'id, recipeId', categories: 'id', photos: 'id, queued', local: 'key', syncMeta: 'key',
    })
    this.on('populate', tx => {
      fromSync.add(tx)
      return tx.table('categories').bulkAdd(seedCategories())
    })
    for (const name of SYNC_TABLES) {
      const table = this.table<SyncRow, string>(name)
      const changed = (tx: Transaction) => {
        if (!fromSync.has(tx)) tx.on('complete', () => this.listeners.forEach(fn => fn()))
      }
      table.hook('creating', (_key, row, tx) => {
        row.updatedAt ??= Date.now()
        changed(tx)
      })
      table.hook('updating', (mods, _key, row, tx) => {
        changed(tx)
        // Toujours plus récent que la version remplacée, même si l'horloge d'un appareil avance.
        return { updatedAt: Math.max(Date.now(), (row.updatedAt ?? 0) + 1, (mods as Partial<SyncRow>).updatedAt ?? 0) }
      })
      table.hook('deleting', (_key, _row, tx) => changed(tx))
    }
  }

  onLocalChange(fn: () => void): void { this.listeners.add(fn) }
}

export const openDb = (name = 'Recettes') => new RecettesDb(name)
export const db = openDb()

export async function deleteRecipe(id: string, base = db): Promise<void> {
  await base.transaction('rw', base.recipes, base.notes, async () => {
    await base.recipes.delete(id)
    await base.notes.where('recipeId').equals(id).delete()
  })
}
