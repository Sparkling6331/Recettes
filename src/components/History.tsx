import { scaled } from '../quantities.ts'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db.ts'
import { historyKey } from '../history.ts'
import { confirm, toast } from '../messages.ts'
import { saveEdit } from '../saveEdit.ts'
import type { Recipe } from '../types.ts'

export default function History({ recipe }: { recipe: Recipe }) {
  const versions = useLiveQuery(async () => (await db.syncMeta.get(historyKey(recipe.id)))?.value as Recipe[] | undefined, [recipe.id])
  if (!versions?.length) return null
  async function restore(old: Recipe) {
    if (!await confirm('Restaurer cette version ?', 'Le texte et les ingrédients seront remplacés. Les photos actuelles seront conservées.', 'Restaurer')) return
    const steps = old.steps.map(s => ({ ...s, photos: recipe.steps.find(now => now.id === s.id)?.photos ?? [] }))
    const result = await saveEdit(recipe, { ...old, steps, photos: recipe.photos }, null)
    toast(result.recipe ? 'Version restaurée' : 'La recette a changé. Vérifie la dernière version.')
  }
  return <details className="card">
    <summary>Historique sur cet appareil</summary>
    {versions.map((v,i) => <details key={i}>
      <summary>{v.title} · {new Date(v.updatedAt ?? 0).toLocaleString('fr')}</summary>
      <p>{v.servings} personnes · {scaled(v,v.servings).ingredients.map(x => x.amount + ' ' + x.name).join(', ')}</p>
      {scaled(v,v.servings).steps.map((s,j) => <p key={j}>{s.map(x => typeof x === 'string' ? x : x.qty).join('')}</p>)}
      <button className="button plain" onClick={() => restore(v)}>Restaurer cette version</button>
    </details>)}
  </details>
}
