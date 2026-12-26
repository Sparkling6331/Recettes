import { useSyncExternalStore } from 'react'

let count = 0
const listeners = new Set<() => void>()
const add = (n: number) => { count += n; listeners.forEach(fn => fn()) }

/** Retient « Enregistrer » tant que `work` n'est pas fini : une photo encore en préparation serait perdue. */
export async function track<T>(work: Promise<T>): Promise<T> {
  add(1)
  try { return await work } finally { add(-1) }
}
export const useBusy = () => useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => count > 0)
