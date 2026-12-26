import { useEffect } from 'react'

/** Garde l'écran allumé. Le téléphone annule la demande quand on quitte l'app : elle est refaite au retour. */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active) return
    let lock: WakeLockSentinel | undefined, here = true
    const hold = async () => {
      if (document.hidden) return
      try {
        const next = await navigator.wakeLock?.request('screen')
        if (here) lock = next
        else next?.release()
      } catch { /* Refusé, par exemple en économie d'énergie : l'app marche quand même. */ }
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => { here = false; document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {}) }
  }, [active])
}
