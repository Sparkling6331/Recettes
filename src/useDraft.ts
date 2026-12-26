import { useEffect, useRef, useState } from 'react'
import { clearDraft, loadDraft, saveDraft } from './draft.ts'
import { useUnsaved } from './update.ts'

/** Une saisie enregistrée sur l'appareil à chaque changement. `value` est null le temps de la lire, ou si `first` n'a rien à proposer. */
export function useDraft<T>(key: string, first: () => T | null) {
  const [value, setValue] = useState<T | null>(null)
  const [ready, setReady] = useState(false)
  const [restored, setRestored] = useState(false)
  const [dirty, setDirty] = useState(false)
  const current = useRef<T | null>(null), start = useRef(first), closed = useRef(false)
  useUnsaved(dirty)
  useEffect(() => { start.current = first })

  useEffect(() => {
    let here = true
    const open = (found: T | null) => {
      if (!here) return
      current.current = found ?? start.current()
      setValue(current.current)
      setRestored(found !== null)
      setDirty(found !== null)
      setReady(true)
    }
    loadDraft<T>(key).then(open, () => open(null))
    return () => { here = false }
  }, [key])

  function change(edit: (value: T) => T) {
    if (current.current === null || closed.current) return
    current.current = edit(current.current)
    setValue(current.current)
    setDirty(true)
    saveDraft(key, current.current).catch(() => {})
  }
  /** Après l'enregistrement : plus rien ne doit recréer de brouillon. */
  async function finish() {
    closed.current = true
    await clearDraft(key)
    setDirty(false)
  }
  /** Abandonne la saisie et repart du début. */
  async function drop() {
    await clearDraft(key)
    current.current = start.current()
    setValue(current.current)
    setRestored(false)
    setDirty(false)
  }
  return { value, ready, restored, change, finish, drop }
}
