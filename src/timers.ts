interface Saved { label: string; total: number; /** Heure de fin ; absente en pause. */ end?: number; /** Reste, en pause. */ left?: number; rung?: boolean }
export interface Timer { key: string; label: string; /** En secondes. */ total: number; remaining: number; state: 'running' | 'paused' | 'done' }

const KEY = 'recettes.timers'
const FORGET = 12 * 3600_000

/** Les minuteurs gardent leur heure de fin : ils restent justes quand le téléphone suspend l'app. `key` : recetteId:etapeId. */
export function createTimers(storage: Pick<Storage, 'getItem' | 'setItem'>, now: () => number) {
  let saved: Record<string, Saved> = {}
  try { saved = JSON.parse(storage.getItem(KEY) ?? '{}') ?? {} } catch { /* Illisible : on repart sans minuteur. */ }
  const listeners = new Set<() => void>()

  function keep() {
    try { storage.setItem(KEY, JSON.stringify(saved)) } catch { /* Stockage plein : le minuteur tourne quand même. */ }
    listeners.forEach(fn => fn())
  }
  const left = (t: Saved) => Math.max(0, t.end === undefined ? t.left ?? 0 : t.end - now())
  const forgotten = (t: Saved) => t.end !== undefined && now() - t.end > FORGET

  function list(): Timer[] {
    return Object.entries(saved).filter(([, t]) => !forgotten(t)).map(([key, t]): Timer => {
      const remaining = Math.ceil(left(t) / 1000)
      return { key, label: t.label, total: t.total / 1000, remaining, state: remaining === 0 ? 'done' : t.end === undefined ? 'paused' : 'running' }
    }).sort((a, b) => a.remaining - b.remaining)
  }

  return {
    list,
    start(key: string, minutes: number, label: string) {
      saved[key] = { label, total: minutes * 60_000, end: now() + minutes * 60_000 }
      keep()
    },
    pause(key: string) {
      const t = saved[key]
      if (t?.end === undefined || left(t) === 0) return
      t.left = left(t)
      delete t.end
      keep()
    },
    resume(key: string) {
      const t = saved[key]
      if (!t || t.end !== undefined) return
      t.end = now() + left(t)
      delete t.left
      keep()
    },
    cancel(key: string) { delete saved[key]; keep() },
    /** Les minuteurs qui viennent de finir, une seule fois chacun. */
    ring(): Timer[] {
      const due = list().filter(t => t.state === 'done' && !saved[t.key].rung)
      if (due.length) { for (const t of due) saved[t.key].rung = true; keep() }
      return due
    },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  }
}

export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = String(seconds % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
