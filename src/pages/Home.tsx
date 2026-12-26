import { useRef, useState } from 'react'
import { Link, useViewTransitionState } from 'react-router-dom'
import Plate from '../components/Plate.tsx'
import { useLibrary } from '../library.ts'
import { duration } from '../quantities.ts'
import { search } from '../search.ts'
import { getLink } from '../sync/invitation.ts'
import { useSync } from '../sync/sync.ts'
import { tint } from '../tint.ts'
import type { Recipe } from '../types.ts'

/** Gardé pendant la visite d'une recette. */
let last: { query: string; category: string | null } = { query: '', category: null }

export default function Home() {
  const { recipes, categories } = useLibrary()
  const sync = useSync()
  const [filter, setFilter] = useState(last)
  const field = useRef<HTMLInputElement>(null)
  const change = (next: Partial<typeof last>) => { last = { ...filter, ...next }; setFilter(last) }
  const used = categories.filter(c => c.id === filter.category || recipes.some(r => r.category === c.id))
  const found = search(recipes, filter.query, filter.category)

  return (
    <div className="screen home">
      <header className="bar">
        <h1 className="brand"><img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="44" height="44" />Recettes</h1>
        <Link className="ghost" to="/reglages" viewTransition>Réglages</Link>
      </header>
      {(sync.status === 'refused' || sync.status === 'outdated' || sync.status === 'error' || (sync.status === 'unreachable' && sync.pending)) && (
        <Link className="alert" to="/reglages" viewTransition>{sync.status === 'unreachable' ? 'Tes changements ne partent pas : le script Google ne répond pas.' : sync.message}</Link>
      )}

      {recipes.length ? <>
        <div className="search">
          <input ref={field} type="search" value={filter.query} onChange={e => change({ query: e.target.value })} aria-label="Rechercher" placeholder="Recette ou ingrédient" enterKeyHint="search" />
          {filter.query && (
            <button aria-label="Effacer la recherche" onClick={() => { change({ query: '' }); field.current?.focus() }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" /><path d="m8 8 8 8m0-8-8 8" /></svg>
            </button>
          )}
        </div>
        <div className="chips" role="group" aria-label="Catégories">
          <button aria-pressed={!filter.category} onClick={() => change({ category: null })}>Toutes</button>
          {used.map(c => <button key={c.id} aria-pressed={filter.category === c.id} onClick={() => change({ category: c.id })}>{c.name}</button>)}
        </div>
        {found.length
          ? <ul className="blocks">{found.map(({ recipe, hits }) => <li key={recipe.id}><Card recipe={recipe} hits={hits} /></li>)}</ul>
          : <p>Aucune recette ici. Change de catégorie ou efface la recherche.</p>}
        <Link className="link" to="/nouvelle" viewTransition>Écrire une recette à la main</Link>
      </> : <>
        <p className="lead">Ton livre est vide. Importe une recette depuis un site, une photo ou un texte, ou écris-la toi-même.</p>
        <Link className="button plain" to="/nouvelle" viewTransition>Écrire une recette</Link>
        {!getLink() && <Link className="button plain" to="/reglages" viewTransition>Relier la base familiale</Link>}
      </>}
      <Link className="fab" to="/importer" viewTransition>+ Importer</Link>
    </div>
  )
}

function Card({ recipe, hits }: { recipe: Recipe; hits: string[] }) {
  const to = `/r/${recipe.id}`, moving = useViewTransitionState(to), { bg, ink } = tint(recipe.id)
  const times = [recipe.prep, recipe.cook, recipe.rest]
  return (
    <Link className="block" to={to} viewTransition style={{ background: bg, color: ink }}>
      <Plate recipe={recipe} named={moving} />
      <h2>{recipe.title}</h2>
      {hits.length > 0 && <p className="hit">Avec : {hits.join(', ')}</p>}
      <p className="meta">
        <span>{times.every(t => t === null) ? 'Temps à compléter' : duration(times.reduce<number>((a, b) => a + (b ?? 0), 0))}</span>
        {recipe.difficulty && <span>{recipe.difficulty}</span>}
        {recipe.cost && <span>{recipe.cost}</span>}
      </p>
    </Link>
  )
}
