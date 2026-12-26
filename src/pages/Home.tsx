import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Peek from '../components/Peek.tsx'
import { Rail, Table } from '../components/Shelf.tsx'
import { getLook } from '../device.ts'
import { useLibrary } from '../library.ts'
import { search } from '../search.ts'
import { getLink } from '../sync/invitation.ts'
import { useSync } from '../sync/sync.ts'

/** Gardé pendant la visite d'une recette. */
let last: { query: string; category: string | null } = { query: '', category: null }

export default function Home() {
  const { recipes, categories } = useLibrary()
  const sync = useSync()
  const [filter, setFilter] = useState(last)
  const field = useRef<HTMLInputElement>(null)
  const change = (next: Partial<typeof last>) => { last = { ...filter, ...next }; setFilter(last) }
  const used = categories.filter(c => c.id === filter.category || recipes.some(r => r.category === c.id))
  const found = useMemo(() => search(recipes, filter.query, filter.category), [recipes, filter])
  const [look] = useState(getLook)
  const [open, setOpen] = useState<{ id: string; card: HTMLElement } | null>(null)
  const opened = open && recipes.find(r => r.id === open.id)
  const shelf = { items: found, onOpen: (r: { id: string }, card: HTMLElement) => setOpen({ id: r.id, card }) }

  // Le présentoir tient dans l’écran : c’est lui qui se balaie, pas la page.
  const fit = look !== 'table' && recipes.length > 0

  return (
    <div className={fit ? 'screen home fit' : 'screen home'}>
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
          ? look === 'table' ? <Table {...shelf} /> : <Rail key={`${filter.category}/${filter.query}`} name={`${filter.category}/${filter.query}`} fashion={look === 'fashion'} {...shelf} />
          : <p>Aucune recette ici. Change de catégorie ou efface la recherche.</p>}
        {!fit && <Link className="link" to="/nouvelle" viewTransition>Écrire une recette à la main</Link>}
      </> : <>
        <p className="lead">Ton livre est vide. Importe une recette depuis un site, une photo ou un texte, ou écris-la toi-même.</p>
        <Link className="button plain" to="/nouvelle" viewTransition>Écrire une recette</Link>
        {!getLink() && <Link className="button plain" to="/reglages" viewTransition>Relier la base familiale</Link>}
      </>}
      <Link className="fab" to="/importer" viewTransition>+ Importer</Link>
      {opened && <Peek key={opened.id} recipe={opened} from={open.card} onClose={() => setOpen(null)} />}
    </div>
  )
}
