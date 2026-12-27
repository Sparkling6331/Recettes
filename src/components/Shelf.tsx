import { useLayoutEffect, useRef, useState } from 'react'
import { useLibrary } from '../library.ts'
import { duration } from '../quantities.ts'
import { eye, lean, turn, walk } from '../relief.ts'
import type { Found } from '../search.ts'
import { tintStyle } from '../tint.ts'
import type { Recipe } from '../types.ts'
import Plate from './Plate.tsx'

interface Props { items: Found[]; onOpen: (recipe: Recipe, card: HTMLElement) => void }
/** Seules les cartes proches de l'écran sont en relief : des centaines d'assiettes ralentiraient le téléphone. */
type Near = [first: number, last: number]
const within = ([first, last]: Near, i: number) => i >= first && i <= last

/** Appelle `place` au plus une fois par image. */
function perFrame(place: () => void) {
  let frame = 0
  return { ask: () => { frame ||= requestAnimationFrame(() => { frame = 0; place() }) }, stop: () => cancelAnimationFrame(frame) }
}

/** La table : les cartes se redressent en montant dans l'écran. */
export function Table({ items, onOpen }: Props) {
  const list = useRef<HTMLUListElement>(null)
  const [near, setNear] = useState<Near>([0, 7])
  useLayoutEffect(() => {
    function place() {
      const middle = innerHeight / 2
      let first = -1, last = -1
      for (const [i, li] of [...list.current?.children ?? []].entries()) {
        const { top, height } = li.getBoundingClientRect(), t = (top + height / 2 - middle) / middle
        if (Math.abs(t) > 2) continue
        if (first < 0) first = i
        last = i;
        (li.firstElementChild as HTMLElement).style.setProperty('--lean', `${lean(t).toFixed(1)}deg`)
      }
      setNear(n => (n[0] === first && n[1] === last ? n : [first, last]))
    }
    const { ask, stop } = perFrame(place)
    place()
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    return () => { stop(); removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }, [items])
  return (
    <ul className="table" ref={list}>
      {items.map((item, i) => <li key={item.recipe.id}><Card item={item} near={within(near, i)} onClick={el => onOpen(item.recipe, el)} /></li>)}
    </ul>
  )
}

/** Gardé pendant la visite d'une recette. */
let left = { name: '', index: 0 }

/** Le présentoir : une grande carte à la fois, les voisines tournées. En `fashion`, elles avancent sur un podium. `name` : le filtre en cours ; un autre filtre repart du début. */
export function Rail({ items, onOpen, name, fashion }: Props & { name: string; fashion: boolean }) {
  const rail = useRef<HTMLUListElement>(null), floor = useRef<HTMLElement>(null)
  const [near, setNear] = useState<Near>([0, 3])
  const [index, setIndex] = useState(0)
  const step = () => (rail.current?.firstElementChild as HTMLElement | null)?.offsetWidth || 1
  const show = (i: number) => rail.current?.scrollTo({ left: i * step(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })

  useLayoutEffect(() => {
    const el = rail.current!
    if (left.name === name) el.scrollLeft = left.index * step()
    function place() {
      const room = el.clientWidth / step(), spread = Math.max(34, Math.min(120, (room - 1) * 50)), pull = room > 2 ? 42 : 22
      const at = el.scrollLeft / step(), middle = Math.max(0, Math.min(items.length - 1, Math.round(at)))
      for (const [i, li] of ([...el.children] as HTMLElement[]).entries()) {
        const d = i - at
        li.style.visibility = (fashion ? d < -.98 || d > 3.4 : Math.abs(d) > 3.4) ? 'hidden' : ''
        li.style.zIndex = String(fashion ? 20 - Math.round(Math.max(-2, Math.min(4, d)) * 5) : 20 - Math.round(Math.min(4, Math.abs(d)) * 5))
        if (fashion) li.style.perspectiveOrigin = eye(d)
        if (Math.abs(d) < 4) (li.firstElementChild as HTMLElement).style.transform = fashion ? walk(d, i, spread) : turn(d, pull)
      }
      floor.current?.style.setProperty('transform', `translateY(${(at % 1 * 80).toFixed(1)}px)`)
      left = { name, index: middle }
      setIndex(middle)
      setNear(n => (n[0] === middle - 3 && n[1] === middle + 3 ? n : [middle - 3, middle + 3]))
    }
    const { ask, stop } = perFrame(place)
    place()
    el.addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    return () => { stop(); el.removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }, [items, name, fashion])

  return (
    <div className={fashion ? 'rail-area catwalk' : 'rail-area'}>
      {fashion && <div className="podium" aria-hidden="true"><div><i ref={floor} /></div></div>}
      <ul className="rail" ref={rail}>
        {items.map((item, i) => <li key={item.recipe.id} data-front={i === index}><Card item={item} near={within(near, i)} cover={fashion} onClick={el => (i === index ? onOpen(item.recipe, el) : show(i))} /></li>)}
      </ul>
      <div className="rail-steps">
        <button disabled={index === 0} onClick={() => show(index - 1)} aria-label="Recette précédente">←</button>
        <span>{index + 1} sur {items.length}</span>
        <button disabled={index >= items.length - 1} onClick={() => show(index + 1)} aria-label="Recette suivante">→</button>
      </div>
    </div>
  )
}

function Card({ item: { recipe, hits }, near, cover = false, onClick }: { item: Found; near: boolean; cover?: boolean; onClick: (card: HTMLElement) => void }) {
  const { categories } = useLibrary()
  return (
    <button className="block tinted" data-near={near} style={tintStyle(recipe.id)} onClick={e => onClick(e.currentTarget)}>
      {near && <><i className="floor" /><i className="edge" /><i className="edge left" /><i className="edge right" /></>}
      <i className="top" />
      {cover && <span className="masthead">{categories.find(c => c.id === recipe.category)?.name}</span>}
      <span className="words">
        <h2>{recipe.title}</h2>
        {hits.length > 0 && <span className="hit">Avec : {hits.join(', ')}</span>}
        <Meta recipe={recipe} />
      </span>
      {near && <Plate recipe={recipe} />}
    </button>
  )
}

export function Meta({ recipe }: { recipe: Recipe }) {
  const times = [recipe.prep, recipe.cook, recipe.rest]
  const active = (recipe.prep ?? 0) + (recipe.cook ?? 0)
  const rest = recipe.rest ?? 0
  const timeLabel = times.every(t => t === null)
    ? 'Temps à compléter'
    : active > 0 && rest > 0
      ? `${duration(active)} (+${duration(rest)})`
      : duration(active + rest)
  return (
    <span className="meta">
      {recipe.favorite && <span aria-label="Favori">♥</span>}
      <span>{timeLabel}</span>
      {recipe.difficulty && <span>{recipe.difficulty}</span>}
      {recipe.cost && <span>{recipe.cost}</span>}
    </span>
  )
}
