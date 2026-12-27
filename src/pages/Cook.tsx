import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Back from '../components/Back.tsx'
import Notes from '../components/Notes.tsx'
import Plate from '../components/Plate.tsx'
import PhotoStrip from '../components/PhotoStrip.tsx'
import StepText from '../components/StepText.tsx'
import { getView } from '../device.ts'
import { editRecipe, useLibrary } from '../library.ts'
import { toast } from '../messages.ts'
import { groupNotes } from '../notes.ts'
import { MAX_SERVINGS, scaled } from '../quantities.ts'
import { clock } from '../timers.ts'
import { tintStyle } from '../tint.ts'
import type { Recipe } from '../types.ts'
import { allowSound, timers, useTimers } from '../useTimers.ts'
import { useWakeLock } from '../useWakeLock.ts'

export default function CookPage() {
  const { id } = useParams(), recipe = useLibrary().recipes.find(r => r.id === id)
  if (recipe?.steps.length) return <Cook key={recipe.id} recipe={recipe} />
  return <div className="screen"><Back /><h1>Recette introuvable</h1></div>
}

const between = (n: number, max: number, otherwise: number) => (Number.isInteger(n) && n >= 1 && n <= max ? n : otherwise)

function Cook({ recipe }: { recipe: Recipe }) {
  const navigate = useNavigate(), { state } = useLocation(), [params, setParams] = useSearchParams()
  const { notes } = useLibrary()
  const servings = between(Number(params.get('p')), MAX_SERVINGS, getView(recipe.id).servings ?? recipe.servings)
  const index = between(Number(params.get('e')), recipe.steps.length, 1) - 1
  const step = recipe.steps[index], last = index === recipe.steps.length - 1
  const amounts = useMemo(() => scaled(recipe, servings), [recipe, servings])
  const [side, setSide] = useState(1)
  const [used, setUsed] = useState<string[]>([])
  const steps = recipe.steps.length

  const go = useCallback((by: number): boolean => {
    const next = index + by
    if (next < 0 || next >= recipe.steps.length) return false
    setSide(by)
    setParams({ p: String(servings), e: String(next + 1) }, { replace: true, state })
    return true
  }, [index, recipe.steps.length, servings, setParams, state])

  // Revient sur la fiche d'où l'on vient, sans l'empiler une seconde fois.
  const leave = useCallback(() => (state?.sheet ? navigate(-1) : navigate(`/r/${recipe.id}`, { replace: true, viewTransition: true })), [navigate, recipe.id, state])
  const { ref, handlers } = useSwipe(go)
  useWakeLock()

  useEffect(() => { document.title = `Cuisiner · ${recipe.title}` }, [recipe.title])

  // Raccourcis clavier (ordinateur / tablette) : flèches pour les étapes, Espace pour le minuteur, Échap pour quitter.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
      else if (e.key === 'Escape') { e.preventDefault(); leave() }
      else if (e.key === ' ' && step.minutes && !target?.closest('button, a')) {
        e.preventDefault()
        const id = `${recipe.id}:${step.id}`
        const active = timers.list().find(t => t.key === id)
        if (!active) { allowSound(); timers.start(id, step.minutes, `${recipe.title}, étape ${index + 1}`) }
        else if (active.state === 'running') timers.pause(id)
        else if (active.state === 'paused') { allowSound(); timers.resume(id) }
        else timers.cancel(id)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [go, leave, recipe.id, recipe.title, step.id, step.minutes, index])

  return (
    <div className="screen cook tinted" style={tintStyle(recipe.id)} {...handlers}>
      <header className="cook-head">
        <button className="round" onClick={leave} aria-label="Quitter">✕</button>
        <h1>Étape <b>{index + 1}</b> sur {steps}</h1>
        {/* L'anneau autour de l'assiette se remplit au fil des étapes. */}
        <div className="filling" style={{ '--done': (index + 1) / steps } as React.CSSProperties}><Plate recipe={recipe} /></div>
      </header>
      <div className="progress" aria-hidden="true">{recipe.steps.map((s, i) => <i key={s.id} className={i <= index ? 'on' : ''} />)}</div>
      <div className="deck" data-left={Math.min(2, steps - 1 - index)}><div className="step" key={step.id} ref={ref} style={{ '--dx': side > 0 ? 1 : -1 } as React.CSSProperties}>
        <p className={step.text.length > 170 ? 'big long' : 'big'} aria-live="polite"><StepText segments={amounts.steps[index]} /></p>
        {step.minutes ? <StepTimer id={`${recipe.id}:${step.id}`} minutes={step.minutes} label={`${recipe.title}, étape ${index + 1}`} /> : null}
        {amounts.uses[index].length > 0 && (
          <ul className={amounts.uses[index].length > 2 ? 'uses compact' : 'uses'} aria-label="Ingrédients de l’étape">
            {amounts.uses[index].map((u, i) => {
              const key = `${step.id}:${i}`, on = used.includes(key)
              return <li key={i}><button aria-pressed={on} onClick={() => setUsed(on ? used.filter(k => k !== key) : [...used, key])}><i aria-hidden="true" /><span>{u}</span></button></li>
            })}
          </ul>
        )}
        <PhotoStrip ids={step.photos} />
        <Notes recipeId={recipe.id} stepId={step.id} notes={groupNotes(recipe, notes).byStep[step.id]} />
      </div></div>
      <nav className="cook-nav">
        {!last && <p className="next"><b>Ensuite</b> <StepText segments={amounts.steps[index + 1]} /></p>}
        <button className="round" disabled={index === 0} onClick={() => go(-1)} aria-label="Précédent">←</button>
        <button className="go" onClick={() => {
          if (last) {
            void editRecipe(recipe.id, r => { r.cookedCount = (r.cookedCount ?? 0) + 1; r.lastCookedAt = Date.now() })
            leave()
            toast('Bon appétit !')
          } else go(1)
        }}>{last ? 'Terminer' : 'Suivant'}</button>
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
        <i><svg viewBox="0 0 24 24" aria-hidden="true"><path d={timer?.state === 'running' ? 'M7 5h4v14H7zM13 5h4v14h-4z' : timer?.state === 'done' ? 'm5 12.500 4.500 4.500L19 7.500l-2-2-7.500 7.500-2.500-2.500z' : 'M8 5v14l11-7z'} /></svg></i>
        <span><b>{clock(remaining)}</b><small>{hint}</small></span>
      </button>
      {timer?.state === 'running' && <p className="soft">Laisse l’app ouverte : le minuteur ne sonne pas si le téléphone est verrouillé.</p>}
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
