import { voicePrefix, validPronunciation, voiceId } from '../pronunciation.ts'
import type { FamilyRow } from '../family.ts'
import type { ShoppingItem } from '../shopping.ts'
import type { Category, Note, Recipe } from '../types.ts'

export const SYNC_TABLES = ['recipes', 'notes', 'categories', 'shopping', 'family'] as const
/** 4 depuis le dictionnaire : une app plus ancienne l'effacerait en réenregistrant, elle doit refuser. */
export const SNAPSHOT_VERSION = 4
export type SyncTable = (typeof SYNC_TABLES)[number]

export interface SyncRow { id: string; updatedAt?: number }
export interface Tables { recipes: Recipe[]; notes: Note[]; categories: Category[]; shopping: ShoppingItem[]; family: FamilyRow[] }
export type Deleted = Record<SyncTable, Record<string, number>>
export interface Snapshot { app: 'recettes'; version: number; tables: Tables; deleted: Deleted }

type Rows = Record<SyncTable, SyncRow[]>

export function emptyPer<T>(make: () => T): Record<SyncTable, T> {
  return Object.fromEntries(SYNC_TABLES.map(t => [t, make()])) as Record<SyncTable, T>
}

/** Ce qu'un simple appui change. Daté à part, pour ne jamais écraser la correction qu'un autre fait à la recette. */
export const MARKS: ReadonlySet<string> = new Set(['favorite', 'favoriteAt', 'cookedCount', 'cookingEvents', 'lastCookedAt'] satisfies (keyof Recipe)[])

/** `row` a le contenu le plus récent ; `other` peut avoir un cœur ou une cuisson plus récents. */
export function mergeMarks(row: Recipe, other: Recipe): Recipe {
  const out = { ...row }
  if ((other.favoriteAt ?? 0) > (row.favoriteAt ?? 0)) {
    out.favoriteAt = other.favoriteAt
    if (other.favorite) out.favorite = true
    else delete out.favorite
  }
  // Les anciennes versions ne connaissent que le total. Chaque nouvelle cuisson a son propre identifiant.
  const events = [...new Set([...(row.cookingEvents ?? []), ...(other.cookingEvents ?? [])])].sort()
  if (events.length) out.cookingEvents = events
  const legacy = (r: Recipe) => Math.max(0, (r.cookedCount ?? 0) - (r.cookingEvents?.length ?? 0))
  const cooked = Math.max(legacy(row), legacy(other)) + events.length
  const last = Math.max(row.lastCookedAt ?? 0, other.lastCookedAt ?? 0)
  if (cooked) out.cookedCount = cooked
  if (last) out.lastCookedAt = last
  return out
}

const stamp = (r: SyncRow) => r.updatedAt ?? 0
const byId = (a: SyncRow, b: SyncRow) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** JSON aux clés triées, sans `undefined` : un même contenu donne un même texte. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`)
      .join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

function mergeDeleted(a: Deleted, b: Deleted): Deleted {
  const out = emptyPer<Record<string, number>>(() => ({}))
  for (const t of SYNC_TABLES) {
    for (const src of [a[t], b[t]]) {
      for (const [id, ts] of Object.entries(src ?? {})) out[t][id] = Math.max(out[t][id] ?? 0, ts)
    }
  }
  return out
}

/** Les lignes d'une base et leur date. */
export type Known = Record<SyncTable, Record<string, number>>
export const knownRows = (tables: Tables): Known =>
  Object.fromEntries(SYNC_TABLES.map(t => [t, Object.fromEntries((tables as Rows)[t].map(r => [r.id, stamp(r)]))])) as Known

/** Une ligne connue au dernier passage et absente maintenant a été supprimée sur cet appareil. Datée au moins comme la ligne, si l'horloge d'ici retarde. */
export function detectDeletions(tables: Tables, known: Partial<Known>, deleted: Deleted, now: number): Deleted {
  const out = mergeDeleted(deleted, emptyPer(() => ({})))
  for (const t of SYNC_TABLES) {
    const present = new Set((tables as Rows)[t].map(r => r.id))
    for (const [id, ts] of Object.entries(known[t] ?? {})) if (!present.has(id)) out[t][id] = Math.max(now, ts, out[t][id] ?? 0)
  }
  return out
}

/** Ligne par ligne, la modification la plus récente gagne ; une suppression gagne sur tout ce qui n'est pas plus récent qu'elle. */
export function mergeSnapshots(local: Snapshot, remote: Snapshot): Snapshot {
  const deleted = mergeDeleted(local.deleted, remote.deleted)
  const tables: Rows = emptyPer(() => [])
  for (const t of SYNC_TABLES) {
    const rows = new Map((local.tables as Rows)[t].map(r => [r.id, r]))
    for (const r of (remote.tables as Rows)[t]) {
      const mine = rows.get(r.id)
      const [row, other] = !mine || stamp(r) >= stamp(mine) ? [r, mine] : [mine, r]
      rows.set(r.id, t === 'recipes' && other ? mergeMarks(row as Recipe, other as Recipe) : row)
    }
    for (const r of rows.values()) {
      if ((deleted[t][r.id] ?? -1) >= stamp(r)) continue
      delete deleted[t][r.id]
      tables[t].push(r)
    }
    tables[t].sort(byId)
  }
  return { app: 'recettes', version: SNAPSHOT_VERSION, tables: tables as Tables, deleted }
}

/** Les catégories fournies avec l'app et jamais modifiées (date 0) n'ont pas à être dans le fichier. */
export function forUpload(s: Snapshot): Snapshot {
  const tables: Rows = emptyPer(() => [])
  for (const t of SYNC_TABLES) tables[t] = (s.tables as Rows)[t].filter(r => stamp(r) > 0).sort(byId)
  // Un ancien client ne sait pas distinguer une prononciation d’un lot.
  const voice = tables.family.some(r=>r.id.startsWith(voicePrefix)) || Object.keys(s.deleted.family).some(id=>id.startsWith(voicePrefix))
  const family = tables.family.length || Object.keys(s.deleted.family).length
  return { ...s, version:voice ? SNAPSHOT_VERSION : family ? 3 : 2, tables: tables as Tables }
}

function validFamily(row: FamilyRow) {
  if ('voice' in row) return validPronunciation(row.voice) && row.id === voiceId(row.voice.term) && !('stock' in row || 'meal' in row)
  if (row.id.startsWith(voicePrefix)) return false
  if ('meal' in row) {
    const m = row.meal
    return /^\d{4}-\d{2}-\d{2}T(12|19):00$/.test(row.id) && typeof m?.id === 'string' &&
      Number.isFinite(m.servings) && m.servings > 0 && (m.leftover === undefined || typeof m.leftover === 'boolean')
  }
  const s = row.stock
  return s?.id === row.id && [s.name, s.place, s.expiry, s.unit].every(x => typeof x === 'string') &&
    (s.qty === null || (Number.isFinite(s.qty) && s.qty > 0))
}

export function parseSnapshot(text: string): Snapshot {
  let d
  try { d = JSON.parse(text) } catch { throw new Error('La base du Drive est illisible. Rien n’a été modifié.') }
  if (d?.app !== 'recettes' || !d.tables || !d.deleted) throw new Error('Le fichier du Drive n’est pas une base Recettes.')
  if (d.version !== 1 && d.version !== 2 && d.version !== 3 && d.version !== SNAPSHOT_VERSION) throw new Error('La base vient d’une version plus récente. Mets l’app à jour.')
  for (const t of SYNC_TABLES) {
    d.tables[t] ??= []
    d.deleted[t] ??= {}
    if (!Array.isArray(d.tables[t]) || !d.tables[t].every((r: SyncRow | null) => typeof r?.id === 'string')) {
      throw new Error('La base du Drive est abîmée. Rien n’a été modifié.')
    }
  }
  if (!d.tables.family.every(validFamily)) throw new Error('Menus, réserves ou prononciations illisibles. Rien n’a été modifié.')
  return d
}
