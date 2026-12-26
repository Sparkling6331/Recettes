import { useState } from 'react'
import { binDays, deleteRecipe, KEPT_DAYS, restoreRecipe } from '../db.ts'
import { useLibrary } from '../library.ts'
import { confirm, toast } from '../messages.ts'
import type { Recipe } from '../types.ts'

/** Les recettes supprimées, partagées comme les autres : chacun peut les restaurer. */
export default function Bin() {
  const { bin } = useLibrary()
  const [now] = useState(Date.now)

  async function restore(r: Recipe) {
    await restoreRecipe(r.id)
    toast(`« ${r.title} » est de retour dans le livre`)
  }
  async function erase(r: Recipe) {
    if (await confirm(`Supprimer « ${r.title} » pour de bon ?`, 'Ses notes disparaîtront aussi, pour toute la famille.', 'Supprimer définitivement')) await deleteRecipe(r.id)
  }

  return (
    <details className="card">
      <summary><h2>Corbeille{bin.length > 0 && ` (${bin.length})`}</h2></summary>
      {bin.length ? <>
        <p className="soft">Une recette supprimée reste ici {KEPT_DAYS} jours, pour toute la famille.</p>
        <ul className="categories bin">
          {bin.map(r => {
            const days = binDays(r, now)
            return (
              <li key={r.id}>
                <span>{r.title}<small>Effacée {days > 1 ? `dans ${days} jours` : 'bientôt'}</small></span>
                <button className="small-button" onClick={() => restore(r)} aria-label={`Restaurer ${r.title}`}>Restaurer</button>
                <button className="icon" onClick={() => erase(r)} aria-label={`Supprimer définitivement ${r.title}`}>✕</button>
              </li>
            )
          })}
        </ul>
      </> : <p>La corbeille est vide.</p>}
    </details>
  )
}
