import type { Note, Recipe } from './types.ts'

/** Range les notes d'une recette. `orphans` : celles d'une étape qui n'existe plus, à montrer quand même. */
export function groupNotes(recipe: Recipe, notes: Note[]): { recipe: Note[]; byStep: Record<string, Note[]>; orphans: Note[] } {
  const byStep: Record<string, Note[]> = Object.fromEntries(recipe.steps.map(s => [s.id, []]))
  const own: Note[] = [], orphans: Note[] = []
  for (const note of notes.filter(n => n.recipeId === recipe.id).sort((a, b) => a.createdAt - b.createdAt)) {
    if (note.stepId === null) own.push(note)
    else (byStep[note.stepId] ?? orphans).push(note)
  }
  return { recipe: own, byStep, orphans }
}
