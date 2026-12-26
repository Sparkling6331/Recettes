/** Ce qui ne concerne que cet appareil : prénom, et pour chaque recette le nombre de personnes et les ingrédients cochés. */
export interface View { servings: number | null; checked: string[] }

const NAME = 'recettes.name', VIEWS = 'recettes.views', KEPT = 30

function read<T>(key: string, otherwise: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? otherwise } catch { return otherwise }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Stockage plein : ce confort est perdu, pas les recettes. */ }
}

export const getName = () => read(NAME, '')
export const setName = (name: string) => write(NAME, name.trim())

type Entry = [string, View]
export const getView = (id: string): View => read<Entry[]>(VIEWS, []).find(([key]) => key === id)?.[1] ?? { servings: null, checked: [] }
export const setView = (id: string, view: View) =>
  write(VIEWS, [[id, view], ...read<Entry[]>(VIEWS, []).filter(([key]) => key !== id)].slice(0, KEPT))

/** Les notes commencées et pas encore enregistrées. `editing` : la note modifiée, ou '' pour une nouvelle. */
export interface PendingNote { editing: string; text: string }
const NOTES = 'recettes.pendingNotes'
export const getPendingNote = (key: string): PendingNote | null => read<Record<string, PendingNote>>(NOTES, {})[key] ?? null
export function setPendingNote(key: string, note: PendingNote | null) {
  const all = read<Record<string, PendingNote>>(NOTES, {})
  if (note) all[key] = note
  else if (key in all) delete all[key]
  else return
  write(NOTES, all)
}
