import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getView, setView } from '../device.ts'
import { toast } from '../messages.ts'
import { MAX_SERVINGS, scaled } from '../quantities.ts'
import { over } from '../relief.ts'
import { addRecipeToShopping } from '../shopping.ts'
import { tintStyle } from '../tint.ts'
import type { Recipe } from '../types.ts'
import Plate from './Plate.tsx'
import { Meta } from './Shelf.tsx'

const TURN = 420

/** La carte se soulève et se retourne : au dos, les ingrédients. `from` : la carte touchée. */
export default function Peek({ recipe, from, onClose }: { recipe: Recipe; from: HTMLElement; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), flip = useRef<HTMLDivElement>(null), shut = useRef<HTMLButtonElement>(null)
  const start = useRef(''), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [servings, setServings] = useState(() => getView(recipe.id).servings ?? recipe.servings)
  const { ingredients } = useMemo(() => scaled(recipe, servings), [recipe, servings])

  useLayoutEffect(() => {
    const el = flip.current!
    if (!dialog.current!.open) dialog.current!.showModal()
    shut.current!.focus({ preventScroll: true })
    start.current = over(from.getBoundingClientRect(), el.getBoundingClientRect())
    el.style.transition = 'none'
    el.style.transform = start.current
    void el.offsetWidth // Pose la carte à son point de départ avant de la retourner.
    el.style.transition = ''
    el.style.transform = 'rotateY(180deg)'
  }, [from])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Une durée fixe, pas la fin de l'animation : si elle ne finissait pas, la fenêtre bloquerait l'app.
  function close() {
    dialog.current!.classList.add('leaving')
    flip.current!.style.transform = start.current
    timer.current ??= setTimeout(onClose, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : TURN)
  }
  function count(n: number) {
    setServings(n)
    setView(recipe.id, { ...getView(recipe.id), servings: n === recipe.servings ? null : n })
  }
  async function shop() {
    const { added } = await addRecipeToShopping(recipe, servings)
    toast(`${added} ${added > 1 ? 'ingrédients ajoutés' : 'ingrédient ajouté'} aux courses`)
  }

  return (
    <dialog ref={dialog} className="peek" aria-labelledby="peek" onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === dialog.current) close() }}>
      <div className="flip tinted" ref={flip} style={tintStyle(recipe.id)}>
        <div className="front" aria-hidden="true"><Plate recipe={recipe} /><strong>{recipe.title}</strong><Meta recipe={recipe} /></div>
        <div className="back">
          <h2 id="peek">{recipe.title}</h2>
          <button ref={shut} className="shut" onClick={close} aria-label="Fermer">✕</button>
          <div className="bar">
            <h3>Ingrédients</h3>
            <div className="pax" role="group" aria-label="Nombre de personnes">
              <button aria-label="Une personne de moins" disabled={servings <= 1} onClick={() => count(servings - 1)}>−</button>
              <output aria-label="Personnes">{servings}</output>
              <button aria-label="Une personne de plus" disabled={servings >= MAX_SERVINGS} onClick={() => count(servings + 1)}>+</button>
            </div>
          </div>
          <ul>{ingredients.map(({ id, amount, name }) => <li key={id}><b>{amount}</b><span>{name}</span></li>)}</ul>
          <button className="link peek-shop" onClick={shop}>+ Ajouter aux courses</button>
          <div className="peek-actions">
            <Link className="button plain" to={`/r/${recipe.id}`} viewTransition>Voir la recette</Link>
            {recipe.steps.length > 0 && <Link className="button" to={`/cuisine/${recipe.id}?p=${servings}&e=1`} viewTransition>Cuisiner</Link>}
          </div>
        </div>
      </div>
    </dialog>
  )
}
