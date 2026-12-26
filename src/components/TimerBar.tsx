import { Link, useLocation } from 'react-router-dom'
import { getView } from '../device.ts'
import { useLibrary } from '../library.ts'
import { clock } from '../timers.ts'
import { timers, useBell, useTimers } from '../useTimers.ts'

/** Les minuteurs en cours, sur tous les écrans, sauf celui de l'étape affichée. */
export default function TimerBar() {
  const list = useTimers(), { recipes } = useLibrary(), { pathname, search } = useLocation()
  useBell(list)
  const shown = list.flatMap(timer => {
    const [recipeId, stepId] = timer.key.split(':')
    const recipe = recipes.find(r => r.id === recipeId), index = recipe?.steps.findIndex(s => s.id === stepId) ?? -1
    const here = pathname === `/cuisine/${recipeId}` && Number(new URLSearchParams(search).get('e') ?? 1) === index + 1
    const to = recipe && index >= 0 ? `/cuisine/${recipeId}?p=${getView(recipeId).servings ?? recipe.servings}&e=${index + 1}` : null
    return here ? [] : [{ ...timer, to, inCook: pathname.startsWith('/cuisine/') }]
  })
  if (!shown.length) return null
  return (
    <aside className="timer-bar" aria-label="Minuteurs">
      {shown.map(t => {
        const text = <><span>{t.label}</span><b>{t.state === 'done' ? 'Terminé' : clock(t.remaining)}{t.state === 'paused' ? ' (pause)' : ''}</b></>
        return (
          <div key={t.key} data-state={t.state}>
            {t.to ? <Link to={t.to} replace={t.inCook} viewTransition>{text}</Link> : <p>{text}</p>}
            {(t.state === 'done' || !t.to) && <button onClick={() => timers.cancel(t.key)} aria-label={`Retirer le minuteur ${t.label}`}>✕</button>}
          </div>
        )
      })}
    </aside>
  )
}
