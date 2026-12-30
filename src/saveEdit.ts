import { remember } from './history.ts'
import { db } from './db.ts'
import { canonical } from './sync/merge.ts'
import type { Recipe, Step } from './types.ts'

/** Ce qui se compare et se garde d'un bloc. Les quantités du texte dépendent des ingrédients et des personnes : ils vont ensemble. */
const GROUPS: [string, (keyof Recipe)[]][] = [
  ['titre', ['title']], ['catégorie', ['category']], ['étiquettes', ['tags']], ['difficulté', ['difficulty']], ['coût', ['cost']],
  ['préparation', ['prep']], ['cuisson', ['cook']], ['repos', ['rest']], ['source', ['source']],
  ['ingrédients et étapes', ['servings', 'ingredients', 'steps']],
]
const content = (r: Recipe, keys: (keyof Recipe)[]) =>
  canonical(keys.map(k => (k === 'steps' ? r.steps.map(s => ({ ...s, photos: [] })) : r[k])))

/** Mon ordre, sans ce que l'autre a retiré, avec ce qu'il a ajouté. */
function mergePhotos(base: string[], mine: string[], now: string[]): string[] {
  const kept = mine.filter(id => now.includes(id) || !base.includes(id))
  return [...kept, ...now.filter(id => !base.includes(id) && !kept.includes(id))]
}
const allPhotos = (r: Recipe) => [...r.photos, ...r.steps.flatMap(s => s.photos)]

/**
 * `mine` est partie de `base`, mais la recette est devenue `now` entre-temps : garde les changements des deux.
 * `conflicts` nomme ce qui a changé des deux côtés ; `prefer` tranche.
 */
export function mergeEdit(base: Recipe, mine: Recipe, now: Recipe, prefer: 'mine' | 'theirs' = 'mine'): { recipe: Recipe; conflicts: string[] } {
  const conflicts: string[] = []
  let recipe: Recipe = { ...now }
  for (const [name, keys] of GROUPS) {
    const [was, me, them] = [base, mine, now].map(r => content(r, keys))
    if (me === was || me === them) continue
    if (them !== was) {
      conflicts.push(name)
      if (prefer === 'theirs') continue
    }
    recipe = { ...recipe, ...Object.fromEntries(keys.map(k => [k, mine[k]])) }
  }

  const photosOf = (steps: Step[], id: string) => steps.find(s => s.id === id)?.photos ?? []
  recipe.photos = mergePhotos(base.photos, mine.photos, now.photos)
  recipe.steps = recipe.steps.map(s => ({ ...s, photos: mergePhotos(photosOf(base.steps, s.id), photosOf(mine.steps, s.id), photosOf(now.steps, s.id)) }))
  // Une photo ajoutée à une étape qui n'existe plus rejoint la recette.
  const before = new Set(allPhotos(base)), placed = new Set(allPhotos(recipe))
  recipe.photos.push(...new Set([...allPhotos(mine), ...allPhotos(now)].filter(id => !before.has(id) && !placed.has(id))))
  return { recipe, conflicts }
}

/** Enregistre une saisie commencée sur `base` (null : nouvelle recette). `recipe` est null s'il faut d'abord trancher les conflits. */
export async function saveEdit(base: Recipe | null, mine: Recipe, prefer: 'mine' | 'theirs' | null, store = db): Promise<{ recipe: Recipe | null; conflicts: string[] }> {
  return store.transaction('rw', store.recipes, store.photos, store.syncMeta, async () => {
    const now = base && await store.recipes.get(base.id)
    if (now) {
      const { recipe, conflicts } = mergeEdit(base, mine, now, prefer ?? undefined)
      if (conflicts.length && !prefer) return { recipe: null, conflicts }
      // Mise à la corbeille pendant la saisie : l'enregistrer la remet dans le livre.
      delete recipe.deletedAt
      await remember(store, now, recipe)
      await store.recipes.put(recipe)
      return { recipe, conflicts }
    }
    let recipe = mine
    if (base) {
      // Supprimée ailleurs : ses photos ont quitté le Drive. Celles gardées ici y retournent, sous une nouvelle recette.
      const here = new Set(await store.photos.where('id').anyOf(allPhotos(mine)).primaryKeys())
      const present = (ids: string[]) => ids.filter(id => here.has(id))
      recipe = { ...mine, id: crypto.randomUUID(), photos: present(mine.photos), steps: mine.steps.map(s => ({ ...s, photos: present(s.photos) })) }
      await store.photos.where('id').anyOf([...here]).modify({ queued: 1 })
    }
    await store.recipes.put(recipe)
    return { recipe, conflicts: [] }
  })
}
