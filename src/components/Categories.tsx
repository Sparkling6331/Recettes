import { db } from '../db.ts'
import { moved } from '../edit.ts'
import { useLibrary } from '../library.ts'
import { ask, confirm, toast } from '../messages.ts'
import { normalize } from '../text.ts'
import type { Category } from '../types.ts'

export default function Categories() {
  const { categories, recipes } = useLibrary()

  /** Demande un nom libre. null : abandonné ou déjà pris. */
  async function askName(title: string, current?: Category): Promise<string | null> {
    const answer = await ask({ title, field: { label: 'Nom', value: current?.name }, choices: [{ value: 'ok', label: 'Enregistrer', kind: 'main' }] })
    if (!answer) return null
    if (categories.some(c => c.id !== current?.id && normalize(c.name) === normalize(answer.text))) { toast(`« ${answer.text} » existe déjà`); return null }
    return answer.text
  }

  async function add() {
    const name = await askName('Nouvelle catégorie')
    if (name) await db.categories.add({ id: crypto.randomUUID(), name, order: Math.max(-1, ...categories.map(c => c.order)) + 1 })
  }
  async function rename(c: Category) {
    const name = await askName('Renommer la catégorie', c)
    if (name && name !== c.name) await db.categories.update(c.id, { name })
  }
  async function move(index: number, by: number) {
    await db.transaction('rw', db.categories, async () => {
      for (const [order, c] of moved(categories, index, by).entries()) if (c.order !== order) await db.categories.update(c.id, { order })
    })
  }
  async function remove(c: Category) {
    const used = recipes.filter(r => r.category === c.id).length
    if (used) return toast(`Impossible : ${used === 1 ? '1 recette est' : `${used} recettes sont`} dans « ${c.name} »`)
    if (await confirm(`Supprimer « ${c.name} » ?`, 'La catégorie disparaîtra pour toute la famille.', 'Supprimer')) await db.categories.delete(c.id)
  }

  return (
    <details className="card">
      <summary><h2>Catégories</h2></summary>
      <ul className="categories">
        {categories.map((c, i) => (
          <li key={c.id}>
            <span>{c.name}</span>
            <button className="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter ${c.name}`}>↑</button>
            <button className="icon" disabled={i === categories.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre ${c.name}`}>↓</button>
            <button className="icon" onClick={() => rename(c)} aria-label={`Renommer ${c.name}`}>✎</button>
            <button className="icon" onClick={() => remove(c)} aria-label={`Supprimer ${c.name}`}>✕</button>
          </li>
        ))}
      </ul>
      <button className="button plain" onClick={add}>+ Catégorie</button>
    </details>
  )
}
