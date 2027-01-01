import { useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useLocation } from 'react-router-dom'
import type { Filter, useFilter } from '../filter.ts'
import { useLibrary } from '../library.ts'
import { allTags, type SortBy } from '../search.ts'
import { readShopping } from '../shopping.ts'
import { useSync } from '../sync/sync.ts'
import { tintStyle } from '../tint.ts'
import { useWide } from '../useWide.ts'
import type { Cost, Difficulty } from '../types.ts'

const DIFFICULTIES: Difficulty[] = ['Facile', 'Moyen', 'Difficile']
const COSTS: Cost[] = ['€', '€€', '€€€']

/** Le haut de l'accueil. En paysage, un volet à gauche de l'accueil et des fiches, avec la liste des recettes. `current` : la fiche affichée. */
export default function Finder({ filter, change, found, current }: ReturnType<typeof useFilter> & { current?: string }) {
  const { recipes, categories } = useLibrary(), sync = useSync(), wide = useWide()
  const shopping = useLiveQuery(() => readShopping()) ?? []
  const toBuy = shopping.filter(i => !i.checked).length
  const field = useRef<HTMLInputElement>(null)
  const used = categories.filter(c => c.id === filter.category || recipes.some(r => r.category === c.id))
  const tags = allTags(recipes)
  const hasFavs = filter.favorites || recipes.some(r => r.favorite)
  const modal = useRef<HTMLDialogElement>(null)
  const closeFilters = () => modal.current?.close()
  const [name,setName] = useState('')
  const [saved,setSaved] = useState<{name:string; filter:Filter}[]>(()=>JSON.parse(localStorage.getItem('recettes.filters') ?? '[]'))
  function keep(list:typeof saved) {
    localStorage.setItem('recettes.filters',JSON.stringify(list))
    setSaved(list)
  }
  const allActive = !filter.untried && !filter.photo && !filter.total && !filter.category && !filter.favorites && !filter.quick && !filter.tag && !filter.difficulty && !filter.cost && filter.maxMinutes == null
  const Title = current ? 'p' : 'h1'
  const logo = <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="44" height="44" />
  return (
    <div className="finder">
      <header className="bar">
        <Title className="brand">{current ? <Link to="/" aria-label="Recettes">{logo}Recettes</Link> : <>{logo}<span>Recettes</span></>}</Title>
        <div className="head-actions">
          <Link className="ghost" to="/courses" viewTransition aria-label={toBuy ? `Courses, ${toBuy} articles` : 'Courses'}>Courses{toBuy > 0 ? ` (${toBuy})` : ''}</Link>
          <Link className="ghost" to="/reglages" viewTransition>Réglages</Link>
        </div>
      </header>
      <nav className="book-nav" aria-label="Navigation du livre">
        <Link className="button plain" to="/accueil" viewTransition>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 10 12 3l9 7v10H15v-7H9v7H3Z" /></svg>
          Accueil
        </Link>
        <Link className="button plain" to="/menus" viewTransition>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <rect x="3" y="5" width="18" height="16" rx="3" />
            <path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2" />
          </svg>
          Menus
        </Link>
      </nav>
      {(sync.status === 'refused' || sync.status === 'outdated' || sync.status === 'error' || (sync.status === 'unreachable' && sync.pending)) && (
        <Link className="alert" to="/reglages" viewTransition>{sync.status === 'unreachable' ? 'Tes changements ne partent pas : le script Google ne répond pas.' : sync.message}</Link>
      )}
      {recipes.length > 0 && <>
        <div className="filters">
          <div className="search-row">
            <div className="search">
              <input id="search-recipes" name="q" ref={field} type="search" value={filter.query} onChange={e => change({ query: e.target.value })} aria-label="Rechercher" placeholder="Recette, ingrédient ou tag" enterKeyHint="search" />
              {filter.query && (
                <button aria-label="Effacer la recherche" onClick={() => { change({ query: '' }); field.current?.focus() }}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" /><path d="m8 8 8 8m0-8-8 8" /></svg>
                </button>
              )}
            </div>
            <select id="sort-recipes" name="sort" className="sort-select" aria-label="Trier les recettes" value={filter.sort} onChange={e => change({ sort: e.target.value as SortBy })}>
              <option value="alpha">A–Z</option>
              <option value="recent">Récentes</option>
              <option value="fast">Rapides</option>
              <option value="cooked">Cuisinées</option>
            </select>
          </div>
          <div className="chips" role="group" aria-label="Filtres et catégories">
            <button aria-pressed={allActive} onClick={() => change({ category: null, favorites: false, quick: false, tag: null, untried:false, photo:false,total:null, difficulty: null, cost: null, maxMinutes: null })}>Toutes</button>
            <button onClick={()=>modal.current?.showModal()}>Filtres{!allActive?' •':''}</button>
            {hasFavs && <button aria-pressed={filter.favorites} onClick={() => change({ favorites: !filter.favorites })}>♥ Favoris</button>}
            <button aria-pressed={filter.quick} onClick={() => change({ quick: !filter.quick })}>≤ 30 min</button>
            {used.map(c => <button key={c.id} aria-pressed={filter.category === c.id} onClick={() => change({ category: filter.category === c.id ? null : c.id })}>{c.name}</button>)}
            {tags.map(t => <button key={t} aria-pressed={filter.tag === t} onClick={() => change({ tag: filter.tag === t ? null : t })}>#{t}</button>)}
          </div>
        </div>
        <dialog ref={modal} className="dialog filter-dialog" aria-label="Filtres avancés"
          onClick={e => { if (e.target === e.currentTarget) closeFilters() }}>
          <div className="filter-header">
            <h2>Filtres avancés</h2>
            <button type="button" className="ghost" onClick={closeFilters}>Fermer</button>
          </div>
          <form method="dialog" onSubmit={e => { e.preventDefault(); closeFilters() }}>
            <select aria-label="Difficulté" value={filter.difficulty ?? ''} onChange={e => change({ difficulty: (e.target.value || null) as Difficulty | null })}>
              <option value="">Difficulté</option>
              {DIFFICULTIES.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="Coût" value={filter.cost ?? ''} onChange={e => change({ cost: (e.target.value || null) as Cost | null })}>
              <option value="">Coût</option>
              {COSTS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select aria-label="Temps max" value={filter.maxMinutes ?? ''} onChange={e => change({ maxMinutes: e.target.value ? +e.target.value : null })}>
              <option value="">Temps</option>
              <option value="15">≤ 15 min</option>
              <option value="30">≤ 30 min</option>
              <option value="60">≤ 1 h</option>
              <option value="90">≤ 1 h 30</option>
            </select>
            <label>Durée avec repos
              <select value={filter.total ?? ''} onChange={e=>change({total:+e.target.value || null})}>
                <option value="">Libre</option>{[30,60,90,120].map(t=><option key={t} value={t}>≤ {t} min</option>)}
              </select>
            </label>
            <label className="tick"><input type="checkbox" checked={filter.untried} onChange={e=>change({untried:e.target.checked})}/>Jamais cuisinées</label>
            <label className="tick"><input type="checkbox" checked={filter.photo} onChange={e=>change({photo:e.target.checked})}/>Avec photo</label>
            <button type="submit" className="button">Voir les résultats ({found.length})</button>
            <label>Nom de la recherche<input value={name} onChange={e=>setName(e.target.value)}/></label>
            <button type="button" className="button plain" disabled={!name.trim()} onClick={()=>{keep([...saved.filter(x=>x.name!==name.trim()),{name:name.trim(),filter}]); setName('')}}>Enregistrer la recherche</button>
            {saved.map(x=><div key={x.name} className="bar">
              <button type="button" className="link" onClick={()=>{change(x.filter);closeFilters()}}>{x.name}</button>
              <button type="button" className="ghost" aria-label={'Supprimer '+x.name} onClick={()=>keep(saved.filter(y=>y!==x))}>×</button>
            </div>)}
          </form>
        </dialog>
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
