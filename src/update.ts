import { useEffect, useSyncExternalStore } from 'react'

export const APP_VERSION = __APP_VERSION__

const CHECK_EVERY = 60_000
const INSTALL_TIMEOUT = 30_000

let available: string | null = null
const listeners = new Set<() => void>()

/** La version plus récente publiée sur le site, s'il y en a une. */
export function useAvailableVersion(): string | null {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => available)
}

function isNewer(candidate: string, current: string): boolean {
  const a = candidate.split('.').map(Number), b = current.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

let checking = false
async function check() {
  if (checking || document.hidden) return
  checking = true
  try {
    // version.json n'est pas dans le cache hors ligne : la demande va toujours jusqu'au site.
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const { version } = await res.json()
    if (!/^\d+\.\d+\.\d+$/.test(version) || !isNewer(version, APP_VERSION) || version === available) return
    available = version
    listeners.forEach(fn => fn())
  } catch { /* Hors ligne : l'app continue avec la version installée. */ } finally {
    checking = false
  }
}

export function startUpdateChecks() {
  check()
  setInterval(check, CHECK_EVERY)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
}

let busy = 0

/** Déclare une saisie ou un minuteur qu'un rechargement interromprait. */
export function useUnsaved(active: boolean) {
  useEffect(() => {
    if (!active) return
    busy++
    return () => { busy-- }
  }, [active])
}
export const hasUnsaved = () => busy > 0

function reached(worker: ServiceWorker, states: ServiceWorkerState[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), INSTALL_TIMEOUT)
    const look = () => {
      if (states.includes(worker.state)) { clearTimeout(timer); resolve() }
      else if (worker.state === 'redundant') { clearTimeout(timer); reject(new Error('install failed')) }
    }
    worker.addEventListener('statechange', look)
    look()
  })
}

/** Télécharge toute la nouvelle version, puis bascule. Ne change rien si le téléchargement échoue. */
export async function installUpdate(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) {
    // Gardé dès le départ : un worker qui échoue aussitôt a déjà quitté `reg` après update().
    let found = reg.installing ?? reg.waiting
    reg.addEventListener('updatefound', () => { found = reg.installing }, { once: true })
    await reg.update()
    const worker = reg.installing ?? reg.waiting ?? found
    if (worker) {
      await reached(worker, ['installed', 'activating', 'activated'])
      if (hasUnsaved()) throw new Error('unsaved')
      worker.postMessage({ type: 'SKIP_WAITING' })
      await reached(worker, ['activated'])
    }
    // Sinon un autre onglet a déjà basculé : recharger suffit.
  }
  location.reload()
}
