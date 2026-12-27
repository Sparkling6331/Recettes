import { duration, scaled } from './quantities.ts'
import type { Recipe } from './types.ts'

/** Met en forme une recette lisible en texte brut, adaptée au nombre de personnes choisi. */
export function formatRecipeText(recipe: Recipe, servings: number): string {
  const amounts = scaled(recipe, servings)
  const lines: string[] = [
    recipe.title,
    `Pour ${servings} ${servings > 1 ? 'personnes' : 'personne'}`,
  ]
  const times = [
    recipe.prep ? `Préparation ${duration(recipe.prep)}` : '',
    recipe.cook ? `Cuisson ${duration(recipe.cook)}` : '',
    recipe.rest ? `Repos ${duration(recipe.rest)}` : '',
  ].filter(Boolean)
  if (times.length) lines.push(times.join(' · '))

  lines.push('', 'Ingrédients')
  for (const ing of amounts.ingredients) {
    lines.push(`- ${ing.amount ? `${ing.amount} ` : ''}${ing.name}`)
  }

  lines.push('', 'Préparation')
  recipe.steps.forEach((step, i) => {
    const body = amounts.steps[i].map(seg => (typeof seg === 'string' ? seg : seg.qty)).join('')
    const timer = step.minutes ? ` (${duration(step.minutes)})` : ''
    lines.push(`${i + 1}. ${body}${timer}`)
  })

  if (recipe.source) lines.push('', `Source : ${recipe.source}`)
  return lines.join('\n')
}

/** Partage via la feuille native du téléphone si disponible, sinon copie dans le presse-papiers. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text })
      return 'shared'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/** Enregistre un fichier. Sur téléphone et tablette, par la feuille de partage (« Enregistrer dans Fichiers ») : une app installée n'a pas toujours de téléchargement. */
export async function saveFile(file: File): Promise<boolean> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(file), link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
