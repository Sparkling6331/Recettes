import { useEffect, useState } from 'react'
import { photoUrl } from './sync/photos.ts'
import { useSync } from './sync/sync.ts'

const ready = new Map<string, string>()

/** L'adresse de la photo ; tout de suite si elle a déjà été affichée. Réessaie après chaque synchronisation. */
export function usePhoto(id: string | undefined): string | null {
  const { lastSync } = useSync()
  const [, refresh] = useState(0)
  const url = id ? ready.get(id) ?? null : null
  useEffect(() => {
    if (!id || url) return
    let here = true
    photoUrl(id).then(found => {
      if (found) ready.set(id, found)
      if (found && here) refresh(n => n + 1)
    }).catch(() => {})
    return () => { here = false }
  }, [id, url, lastSync])
  return url
}
