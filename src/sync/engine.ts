import { historyKey, remember } from '../history.ts'
import Dexie from 'dexie'
import { emptyBin, fromSync, seedCategories, type RecettesDb } from '../db.ts'
import type { Recipe } from '../types.ts'
import { ApiError, type ApiErrorKind } from './api.ts'
import { canonical, detectDeletions, emptyPer, forUpload, knownRows, mergeSnapshots, parseSnapshot, SNAPSHOT_VERSION, SYNC_TABLES, type Deleted, type Known, type Snapshot, type SyncRow, type Tables } from './merge.ts'
import { toBase64, type CallScript } from './photos.ts'

export type SyncStatus = 'local' | 'syncing' | 'ok' | 'offline' | 'unreachable' | 'refused' | 'outdated' | 'error'
export interface SyncState { status: SyncStatus; pending: boolean; lastSync: number | null; message?: string }
export type JoinMode = 'merge' | 'replace'

const STATUS: Partial<Record<ApiErrorKind, SyncStatus>> = { code: 'refused', outdated: 'outdated', unreachable: 'unreachable' }
const ATTEMPTS = 5

const citedPhotos = (recipes: Recipe[]) => new Set(recipes.flatMap(r => [...r.photos, ...r.steps.flatMap(s => s.photos)]))
const emptySnapshot = (): Snapshot => ({ app: 'recettes', version: SNAPSHOT_VERSION, tables: emptyPer(() => []) as Tables, deleted: emptyPer(() => ({})) })

/** Échange la base et les photos d'un appareil avec le script. `getCall` rend null sans invitation. */
export function createEngine(db: RecettesDb, getCall: () => CallScript | null, saved: Pick<SyncState, 'pending' | 'lastSync'> = { pending: false, lastSync: null }) {
  let state: SyncState = { status: getCall() ? 'syncing' : 'local', ...saved }
  const listeners = new Set<() => void>()
  function setState(patch: Partial<SyncState>) {
    state = { ...state, message: undefined, ...patch }
    listeners.forEach(fn => fn())
  }

  let edits = 0, sent = saved.pending ? -1 : 0, started = 0
  let lastRev: string | null = null
  let running: Promise<void> | null = null
  let again: Promise<void> | null = null
  const tables = SYNC_TABLES.map(t => db.table(t))

  db.onLocalChange(() => {
    edits++
    if (!state.pending) setState({ pending: true, message: state.message })
  })

  const meta = async <T>(key: string, otherwise: T): Promise<T> => ((await db.syncMeta.get(key))?.value as T | undefined) ?? otherwise

  /** Fusionne `remote` dans la base locale, en une transaction, et rend le résultat. */
  async function mergeLocal(remote: Snapshot | null): Promise<Snapshot> {
    return db.transaction('rw', [...tables, db.syncMeta], async () => {
      fromSync.add(Dexie.currentTransaction)
      const local = { recipes: await db.recipes.toArray(), notes: await db.notes.toArray(), categories: await db.categories.toArray(), shopping: await db.shopping.toArray(), family: await db.family.toArray() }
      const known = await meta<Partial<Known>>('known', {})
      const deleted = detectDeletions(local, known, await meta<Deleted>('deleted', emptyPer(() => ({}))), Date.now())
      let merged: Snapshot = { app: 'recettes', version: SNAPSHOT_VERSION, tables: local, deleted }

      // Les photos que cet appareil vient de retirer : à lui de les mettre à la corbeille.
      const here = citedPhotos(local.recipes)
      const dropped = (await meta<string[]>('cited', [])).filter(id => !here.has(id))
      const trash = new Set([...await meta<string[]>('trash', []), ...dropped])

      if (remote) {
        merged = mergeSnapshots(merged, remote)
        const winners = new Map(merged.tables.recipes.map(r => [r.id, r]))
        await db.syncMeta.bulkDelete(local.recipes.filter(r => !winners.has(r.id)).map(r => historyKey(r.id)))
        for (const candidate of [...local.recipes, ...remote.tables.recipes]) {
          const winner = winners.get(candidate.id)
          if (winner && winner !== candidate && candidate.updatedAt !== undefined) await remember(db, candidate, winner)
        }
        for (const t of SYNC_TABLES) {
          const mine: SyncRow[] = local[t], next: SyncRow[] = merged.tables[t]
          const before = new Map(mine.map(r => [r.id, canonical(r)]))
          const changed = next.filter(r => before.get(r.id) !== canonical(r))
          const kept = new Set(next.map(r => r.id))
          await db.table(t).bulkDelete([...mine.filter(r => !kept.has(r.id)), ...changed].map(r => r.id))
          await db.table(t).bulkAdd(changed)
        }
      }
      await db.syncMeta.bulkPut([
        { key: 'known', value: knownRows(merged.tables) },
        { key: 'deleted', value: merged.deleted },
        { key: 'cited', value: [...citedPhotos(merged.tables.recipes)] },
        { key: 'trash', value: [...trash] },
      ])
      return merged
    })
  }

  /** Les photos à envoyer. Une photo que rien ne cite appartient à un brouillon : elle attend. */
  async function queuedPhotos(): Promise<string[]> {
    const cited = citedPhotos(await db.recipes.toArray())
    return (await db.photos.where('queued').equals(1).primaryKeys()).filter(id => cited.has(id))
  }

  /** Un échec n'arrête pas l'échange : la recette passe quand même, et la photo sera réessayée. */
  async function sendPhotos(call: CallScript): Promise<void> {
    for (const id of await queuedPhotos()) {
      const photo = await db.photos.get(id)
      if (!photo) continue
      try {
        await call('photoAdd', { id, data: toBase64(photo.data) })
        await db.photos.update(id, { queued: 0 })
      } catch (e) {
        if (!(e instanceof ApiError)) throw e
        if (e.kind !== 'failure' && e.kind !== 'invalid') return
      }
    }
  }

  async function sendBase(call: CallScript, unsent: boolean): Promise<void> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const known = unsent ? null : lastRev
      const answer = await call<{ rev: string; data?: string | null; same?: boolean }>('read', known ? { rev: known } : {})
      if (answer.same) return
      const remote = answer.data ? parseSnapshot(answer.data) : emptySnapshot()
      const merged = forUpload(await mergeLocal(remote))
      if (canonical(merged) === canonical(forUpload(remote))) { lastRev = answer.rev; return }
      try {
        lastRev = (await call<{ rev: string }>('write', { base: answer.rev, data: JSON.stringify(merged) })).rev
        return
      } catch (e) {
        // Un autre appareil vient d'enregistrer : on repart de sa version.
        if (!(e instanceof ApiError) || e.kind !== 'conflict') throw e
      }
    }
    throw new Error('Un autre appareil enregistre en même temps. Nouvel essai dans un instant.')
  }

  async function emptyTrash(call: CallScript): Promise<void> {
    const cited = citedPhotos(await db.recipes.toArray())
    const failed: string[] = []
    for (const id of await meta<string[]>('trash', [])) {
      if (cited.has(id)) continue
      await call('photoTrash', { id }).catch(() => failed.push(id))
      await db.photos.delete(id)
    }
    await db.syncMeta.put({ key: 'trash', value: failed })
    // Copies de photos retirées par un autre appareil.
    // Par leurs seuls identifiants : relire chaque photo à chaque échange coûterait des dizaines de Mo.
    const extra = (await db.photos.where('queued').equals(0).primaryKeys()).filter(id => !cited.has(id))
    if (extra.length) await db.photos.bulkDelete(extra)
  }

  async function exchange(call: CallScript): Promise<void> {
    started = edits
    const editsAtStart = edits, unsent = edits !== sent
    // Date les suppressions maintenant, même si l'échange échoue ensuite.
    if (unsent) await mergeLocal(null)
    await sendPhotos(call)
    await sendBase(call, unsent)
    sent = editsAtStart
    await emptyTrash(call)
    await emptyBin(db)
    const pending = edits !== sent || (await queuedPhotos()).length > 0
    setState({ status: getCall() ? 'ok' : 'local', pending, lastSync: Date.now() })
  }

  function syncNow(): Promise<void> {
    if (running) {
      // Une modification faite pendant l'échange part juste après.
      if (edits !== started) again ??= running.then(() => { again = null; return syncNow() })
      return again ?? running
    }
    const call = getCall()
    if (!call) { if (state.status !== 'local') setState({ status: 'local' }); return emptyBin(db).catch(() => {}) }
    // Une vérification de routine ne fait pas clignoter l'indicateur.
    if (state.pending || state.status !== 'ok') setState({ status: 'syncing' })
    running = exchange(call)
      .catch(e => {
        let status = (e instanceof ApiError && STATUS[e.kind]) || 'error'
        // Google qui répond par une page d'erreur ressemble à une panne de réseau : seul le téléphone sait s'il est hors ligne.
        if (status === 'unreachable' && navigator.onLine === false) status = 'offline'
        setState({ status: getCall() ? status : 'local', message: e instanceof Error ? e.message : 'Synchronisation impossible.' })
      })
      .finally(() => { running = null })
    return running
  }

  /** Avant de rejoindre une base : oublie la précédente, et vide l'appareil en mode « replace ». */
  async function prepareJoin(mode: JoinMode): Promise<void> {
    await running
    await db.transaction('rw', [...tables, db.photos, db.syncMeta], async () => {
      fromSync.add(Dexie.currentTransaction)
      await db.syncMeta.clear()
      if (mode === 'replace') {
        // La liste de courses reste : elle rejoint celle de la famille.
        for (const table of [...tables.filter(t => t.name !== 'shopping'), db.photos]) await table.clear()
        await db.categories.bulkAdd(seedCategories())
      } else await db.photos.toCollection().modify({ queued: 1 })
    })
    lastRev = null
    sent = mode === 'replace' ? edits : -1
    setState({ pending: mode === 'merge', lastSync: null })
  }

  return {
    syncNow,
    prepareJoin,
    state: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  }
}
