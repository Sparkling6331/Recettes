import { useSyncExternalStore } from 'react'
import { flushAlexa, forgetAlexa } from '../alexa.ts'
import { db } from '../db.ts'
import { dropSentShopping } from '../shopping.ts'
import { call } from './api.ts'
import { createEngine, type JoinMode, type SyncState } from './engine.ts'
import { getLink, setLink, type Link } from './invitation.ts'
import { currentCall } from './photos.ts'

const SAVED = 'recettes.sync'
const POLL = 60_000
const AFTER_EDIT = 1200

function saved(): { pending: boolean; lastSync: number | null } {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? '{}')
    return { pending: s.pending === true, lastSync: s.lastSync ?? null }
  } catch { return { pending: false, lastSync: null } }
}

const engine = createEngine(db, currentCall, saved())

let flushing: Promise<void> | null = null
/** Envoie à Alexa ce qui attend. Séparé des recettes : un échec de l'un ne retient pas l'autre. */
export function sendToAlexa(): Promise<void> {
  const callScript = currentCall()
  if (!callScript) return Promise.resolve()
  return flushing ??= flushAlexa(callScript).finally(() => { flushing = null })
}

export function syncNow(): Promise<void> {
  void dropSentShopping()
  void sendToAlexa()
  return engine.syncNow()
}

export function useSync(): SyncState {
  return useSyncExternalStore(engine.subscribe, engine.state)
}

/** Vérifie l'accès avant de toucher à quoi que ce soit sur l'appareil. */
export async function join(link: Link, mode: JoinMode): Promise<void> {
  await call(link, 'hello')
  // Même base, nouveau code : rien à réinitialiser.
  if (getLink()?.url === link.url) { setLink(link); return engine.syncNow() }
  setLink(null)
  await forgetAlexa()
  await engine.prepareJoin(mode)
  setLink(link)
  await engine.syncNow()
}

/** Les recettes restent sur l'appareil. */
export function leave(): void {
  setLink(null)
  void forgetAlexa()
  engine.syncNow()
}

export function startSync(): void {
  engine.subscribe(() => {
    const { pending, lastSync } = engine.state()
    localStorage.setItem(SAVED, JSON.stringify({ pending, lastSync }))
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  db.onLocalChange(() => {
    // Sans cela, le navigateur peut effacer les recettes quand la place manque.
    navigator.storage?.persist?.().catch(() => {})
    clearTimeout(timer)
    timer = setTimeout(engine.syncNow, AFTER_EDIT)
  })
  const wake = () => { if (!document.hidden) syncNow() }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
  setInterval(wake, POLL)
  wake()
}
