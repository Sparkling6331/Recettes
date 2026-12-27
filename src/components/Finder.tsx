import { useLayoutEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { useFilter } from '../filter.ts'
import { useLibrary } from '../library.ts'
import { useSync } from '../sync/sync.ts'
import { tintStyle } from '../tint.ts'
import { useWide } from '../useWide.ts'

/** Le haut de l'accueil. En paysage, un volet à gauche de l'accueil et des fiches, avec la liste des recettes. `current` : la fiche affichée. */
export default function Finder({ filter, change, found, current }: ReturnType<typeof useFilter> & { current?: string }) {
  const { recipes, categories } = useLibrary(), sync = useSync(), wide = useWide()
  const field = useRef<HTMLInputElement>(null)
  const used = categories.filter(c => c.id === filter.category || recipes.some(r => r.category === c.id))
  const Title = current ? 'p' : 'h1'
  return (
    <div className="finder">
      <header className="bar">
        <Title className="brand"><img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="44" height="44" />{current ? <Link to="/">Recettes</Link> : <span>Recettes</span>}</Title>
        <Link className="ghost" to="/reglages" viewTransition>Réglages</Link>
      </header>
      {(sync.status === 'refused' || sync.status === 'outdated' || sync.status === 'error' || (sync.status === 'unreachable' && sync.pending)) && (
        <Link className="alert" to="/reglages" viewTransition>{sync.status === 'unreachable' ? 'Tes changements ne partent pas : le script Google ne répond pas.' : sync.message}</Link>
      )}
      {recipes.length > 0 && <>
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
        {wide && <Titles found={found} current={current} />}
      </>}
      <Link className="fab" to="/importer" viewTransition>+ Importer</Link>
    </div>
  )
}

/** Gardé pendant le passage de l'accueil à une fiche. */
let scrolled = 0

function Titles({ found, current }: { found: ReturnType<typeof useFilter>['found']; current?: string }) {
  const list = useRef<HTMLUListElement>(null), { key } = useLocation()
  useLayoutEffect(() => {
    const el = list.current!
    el.scrollTop = scrolled
    const row = el.querySelector<HTMLElement>('[aria-current]')?.parentElement
    if (row) el.scrollTop = Math.max(row.offsetTop + row.offsetHeight - el.clientHeight, Math.min(el.scrollTop, row.offsetTop))
  }, [current])
  return (
    <nav className="titles" aria-label="Recettes">
      <ul ref={list} onScroll={e => { scrolled = e.currentTarget.scrollTop }}>
        {/* D'une fiche à l'autre, on remplace : « Retour » ramène à l'accueil et non à la fiche d'avant. */}
        {found.map(({ recipe: r }) => (
          <li key={r.id}><Link to={`/r/${r.id}`} replace={!!current && key !== 'default'} aria-current={r.id === current ? 'page' : undefined} style={tintStyle(r.id)}>{r.title}</Link></li>
        ))}
      </ul>
      {!found.length && <p className="soft">Aucune recette ici.</p>}
    </nav>
  )
}
