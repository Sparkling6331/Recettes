import type { FamilyRow } from './family.ts'
import { historyKey } from './history.ts'
import Dexie, { type Table, type Transaction } from 'dexie'
import { canonical, MARKS, SYNC_TABLES, type SyncRow } from './sync/merge.ts'
import type { Outbox } from './alexa.ts'
import type { ShoppingItem } from './shopping.ts'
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
  shopping!: Table<ShoppingItem, string>
  family!: Table<FamilyRow, string>
  /** Propre à l'appareil : brouillons, minuteurs, prénom. */
  local!: Table<{ key: string; value: unknown }, string>
  syncMeta!: Table<{ key: string; value: unknown }, string>
  private listeners = new Set<() => void>()

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      recipes: 'id', notes: 'id, recipeId', categories: 'id', photos: 'id, queued', local: 'key', syncMeta: 'key',
    })
    // La liste de courses tenait dans une seule ligne propre à l'appareil.
    this.version(2).stores({ shopping: 'id' }).upgrade(async tx => {
      const row = await tx.table('local').get('shopping')
      if (Array.isArray(row?.value)) {
        const now = Date.now(), first = now - row.value.length
        const waiting = new Set((((await tx.table('local').get('alexa'))?.value as Outbox | undefined)?.items ?? []).map(i => i.id))
        await tx.table('shopping').bulkAdd((row.value as ShoppingItem[]).map((item, i) => ({ ...item, ...(item.alexa && !waiting.has(item.alexa) ? { arrived: true } : {}), at: first + i, updatedAt: now })))
      }
      await tx.table('local').delete('shopping')
    })
    this.version(3).stores({ family: 'id' })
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
        const keys = Object.keys(mods), was = row as unknown as Record<string, unknown>, now = mods as Record<string, unknown>
        // Dexie signale toutes les listes, même inchangées : seul leur contenu compte.
        if (name === 'recipes' && keys.some(k => MARKS.has(k)) && keys.every(k => MARKS.has(k) || canonical(now[k]) === canonical(was[k]))) return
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

// ---------- Corbeille ----------

export const KEPT_DAYS = 30
const DAY = 86_400_000

/** La recette reste dans la base, avec ses notes et ses photos : chacun peut la restaurer. */
export async function trashRecipe(id: string, base = db): Promise<void> {
  await base.recipes.update(id, { deletedAt: Date.now() })
}

export async function restoreRecipe(id: string, base = db): Promise<void> {
  await base.recipes.where('id').equals(id).modify(recipe => { delete recipe.deletedAt })
}

/** Jours restants avant l'effacement. */
export const binDays = (recipe: Recipe, now: number) => Math.ceil((recipe.deletedAt! - now) / DAY) + KEPT_DAYS

/** Supprime pour de bon, sans retour possible. */
export async function deleteRecipe(id: string, base = db): Promise<void> {
  await base.transaction('rw', base.recipes, base.notes, base.syncMeta, () => erase([id], base))
}

/** Efface ce qui a dépassé le délai. À n'appeler qu'une fois à jour : la recette a pu être restaurée ailleurs. */
export async function emptyBin(base = db): Promise<void> {
  const limit = Date.now() - KEPT_DAYS * DAY
  await base.transaction('rw', base.recipes, base.notes, base.syncMeta, async () => {
    const old = await base.recipes.filter(r => r.deletedAt !== undefined && r.deletedAt < limit).primaryKeys()
    if (old.length) await erase(old, base)
  })
}

async function erase(ids: string[], base: RecettesDb): Promise<void> {
  await base.recipes.bulkDelete(ids)
  await base.syncMeta.bulkDelete(ids.map(historyKey))
  await base.notes.where('recipeId').anyOf(ids).delete()
}
