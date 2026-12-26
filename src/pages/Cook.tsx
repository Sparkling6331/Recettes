import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Back from '../components/Back.tsx'
import Notes from '../components/Notes.tsx'
import PhotoStrip from '../components/PhotoStrip.tsx'
import StepText from '../components/StepText.tsx'
import { getView } from '../device.ts'
import { useLibrary } from '../library.ts'
import { toast } from '../messages.ts'
import { groupNotes } from '../notes.ts'
import { scaled } from '../quantities.ts'
import { clock } from '../timers.ts'
import { tint } from '../tint.ts'
import type { Recipe } from '../types.ts'
import { allowSound, timers, useTimers } from '../useTimers.ts'

export default function CookPage() {
  const { id } = useParams(), recipe = useLibrary().recipes.find(r => r.id === id)
  if (recipe?.steps.length) return <Cook key={recipe.id} recipe={recipe} />
  return <div className="screen"><Back /><h1>Recette introuvable</h1></div>
}

const between = (n: number, max: number, otherwise: number) => (Number.isInteger(n) && n >= 1 && n <= max ? n : otherwise)

function Cook({ recipe }: { recipe: Recipe }) {
  const navigate = useNavigate(), { state } = useLocation(), [params, setParams] = useSearchParams()
  const { notes } = useLibrary()
  const servings = between(Number(params.get('p')), 50, getView(recipe.id).servings ?? recipe.servings)
  const index = between(Number(params.get('e')), recipe.steps.length, 1) - 1
  const step = recipe.steps[index], last = index === recipe.steps.length - 1
  const amounts = useMemo(() => scaled(recipe, servings), [recipe, servings])
  const [side, setSide] = useState(1)
  const { ref, handlers } = useSwipe(go)
  useWakeLock()

  function go(by: number): boolean {
    const next = index + by
    if (next < 0 || next >= recipe.steps.length) return false
    setSide(by)
    setParams({ p: String(servings), e: String(next + 1) }, { replace: true, state })
    return true
  }
  // Revient sur la fiche d'où l'on vient, sans l'empiler une seconde fois.
  const leave = () => (state?.sheet ? navigate(-1) : navigate(`/r/${recipe.id}`, { replace: true, viewTransition: true }))
  const { bg, ink } = tint(recipe.id)

  return (
    <div className="screen cook" style={{ '--c': bg, '--ci': ink } as React.CSSProperties} {...handlers}>
      <header className="bar"><button className="ghost" onClick={leave}>Quitter</button><h1>Étape {index + 1} sur {recipe.steps.length}</h1></header>
      <div className="progress" aria-hidden="true">{recipe.steps.map((s, i) => <i key={s.id} className={i <= index ? 'on' : ''} />)}</div>
      <div className="step" key={step.id} ref={ref} style={{ '--dx': side > 0 ? '70px' : '-70px' } as React.CSSProperties}>
        <p className="big" aria-live="polite"><StepText segments={amounts.steps[index]} /></p>
        {amounts.uses[index].length > 0 && <ul className="uses">{amounts.uses[index].map((u, i) => <li key={i}>{u}</li>)}</ul>}
        {step.minutes ? <StepTimer id={`${recipe.id}:${step.id}`} minutes={step.minutes} label={`${recipe.title}, étape ${index + 1}`} /> : null}
        <PhotoStrip ids={step.photos} />
        <Notes recipeId={recipe.id} stepId={step.id} notes={groupNotes(recipe, notes).byStep[step.id]} />
      </div>
      <nav className="cook-nav">
        <button disabled={index === 0} onClick={() => go(-1)}>Précédent</button>
        <button className="go" onClick={() => { if (last) { leave(); toast('Bon appétit !') } else go(1) }}>{last ? 'Terminer' : 'Suivant'}</button>
      </nav>
    </div>
  )
}

function StepTimer({ id, minutes, label }: { id: string; minutes: number; label: string }) {
  const timer = useTimers().find(t => t.key === id)
  const total = timer?.total ?? minutes * 60, remaining = timer?.remaining ?? total
  const [action, hint, run] = !timer ? ['Lancer le minuteur', 'toucher pour lancer', () => { allowSound(); timers.start(id, minutes, label) }] as const
    : timer.state === 'running' ? ['Mettre le minuteur en pause', 'en cours', () => timers.pause(id)] as const
    : timer.state === 'paused' ? ['Reprendre le minuteur', 'en pause', () => { allowSound(); timers.resume(id) }] as const
    : ['Remettre le minuteur à zéro', 'terminé', () => timers.cancel(id)] as const
  return (
    <div className="timer-area">
      <button className="timer" data-state={timer?.state} style={{ '--p': `${100 - remaining / total * 100}%` } as React.CSSProperties} aria-label={`${action}, ${clock(remaining)}`} onClick={run}>
        <span><b>{clock(remaining)}</b><small>{hint}</small></span>
      </button>
      {timer && timer.state !== 'done' && <button className="link" onClick={() => timers.cancel(id)}>Arrêter le minuteur</button>}
    </div>
  )
}

/** L'étape suit le doigt, puis change si le geste est assez long. */
function useSwipe(go: (by: number) => boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; sideways: boolean | null } | null>(null)
  const place = (x: number) => { if (ref.current) { ref.current.style.transform = x ? `translateX(${x}px)` : ''; ref.current.style.transition = x ? 'none' : '' } }
  return {
    ref,
    handlers: {
      onTouchStart(e: React.TouchEvent) {
        const { clientX: x, clientY: y } = e.touches[0]
        // Le bord gauche appartient au geste « retour » du téléphone ; une rangée de photos défile d'elle-même.
        const free = e.touches.length === 1 && x > 24 && !(e.target as Element).closest('textarea, input, .shots, dialog')
        start.current = free ? { x, y, sideways: null } : null
      },
      onTouchMove(e: React.TouchEvent) {
        const s = start.current
        if (!s) return
        const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y
        if (s.sideways === null && Math.hypot(dx, dy) > 10) s.sideways = Math.abs(dx) > Math.abs(dy)
        if (s.sideways) place(dx * .8)
      },
      onTouchEnd(e: React.TouchEvent) {
        const s = start.current
        start.current = null
        if (!s?.sideways) return
        const dx = e.changedTouches[0].clientX - s.x
        if (Math.abs(dx) < 60 || !go(dx < 0 ? 1 : -1)) place(0)
      },
      onTouchCancel() { start.current = null; place(0) },
    },
  }
}

/** Garde l'écran allumé. Le téléphone annule la demande quand on quitte l'app : elle est refaite au retour. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, here = true
    const hold = async () => {
      if (document.hidden) return
      try {
        const next = await navigator.wakeLock?.request('screen')
        if (here) lock = next
        else next?.release()
      } catch { /* Refusé, par exemple en économie d'énergie : on cuisine quand même. */ }
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => { here = false; document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {}) }
  }, [])
}
