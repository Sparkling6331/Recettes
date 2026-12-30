import type { RecettesDb } from './db.ts'
import { canonical, MARKS } from './sync/merge.ts'
import type { Recipe } from './types.ts'

export const historyKey = (id: string) => 'versions/' + id
export function content(r: Recipe) {
  return canonical(Object.fromEntries(Object.entries(r).filter(([k]) => !MARKS.has(k) && k !== 'updatedAt')))
}

// Dans la transaction qui remplace la recette. Les photos ne sont pas dupliquées.
export async function remember(db: RecettesDb, old: Recipe, next: Recipe) {
  if (content(old) === content(next)) return
  const key = historyKey(old.id)
  const versions = (await db.syncMeta.get(key))?.value as Recipe[] | undefined
  await db.syncMeta.put({ key, value: [old, ...(versions ?? []).slice(0, 9)] })
}
