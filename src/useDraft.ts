import { useEffect, useRef, useState } from 'react'
import { clearDraft, loadDraft, saveDraft } from './draft.ts'
import { useUnsaved } from './update.ts'

/** Une saisie enregistrée sur l'appareil à chaque changement. `value` est null le temps de la lire. */
export function useDraft<T>(key: string, first: () => T) {
  const [value, setValue] = useState<T | null>(null)
  const [restored, setRestored] = useState(false)
  const [dirty, setDirty] = useState(false)
  const current = useRef<T | null>(null), start = useRef(first)
  useUnsaved(dirty)

  useEffect(() => {
    let here = true
    const open = (found: T | null) => {
      if (!here) return
      current.current = found ?? start.current()
      setValue(current.current)
      setRestored(found !== null)
      setDirty(found !== null)
    }
    loadDraft<T>(key).then(open, () => open(null))
    return () => { here = false }
  }, [key])

  function change(edit: (value: T) => T) {
    if (current.current === null) return
    current.current = edit(current.current)
    setValue(current.current)
    setDirty(true)
    saveDraft(key, current.current).catch(() => {})
  }
  /** Oublie la saisie, après l'avoir enregistrée ou abandonnée. */
  async function drop() {
    await clearDraft(key)
    current.current = start.current()
    setValue(current.current)
    setRestored(false)
    setDirty(false)
  }
  return { value, restored, change, drop }
}
