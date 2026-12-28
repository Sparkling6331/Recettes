import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Finder from '../components/Finder.tsx'
import Peek from '../components/Peek.tsx'
import { Rail, Table } from '../components/Shelf.tsx'
import { useLook } from '../device.ts'
import { useFilter } from '../filter.ts'
import { useLibrary } from '../library.ts'
import { toast } from '../messages.ts'
import { addStarterRecipes } from '../starterRecipes.ts'
import { getLink } from '../sync/invitation.ts'

export default function Home() {
  const { recipes } = useLibrary(), filtering = useFilter(), { filter, found } = filtering
  const look = useLook()
  const [open, setOpen] = useState<{ id: string; card: HTMLElement } | null>(null)
  const [seeding, setSeeding] = useState(false)
  const opened = open && recipes.find(r => r.id === open.id)
  const shelf = { items: found, onOpen: (r: { id: string }, card: HTMLElement) => setOpen({ id: r.id, card }) }

  useEffect(() => { document.title = 'Recettes' }, [])

  // Un autre filtre, choisi au milieu de la liste : les résultats se lisent depuis le premier.
  const results = useRef<HTMLDivElement>(null), shown = useRef(filter)
  useLayoutEffect(() => {
    if (shown.current === filter) return
    shown.current = filter
    const bar = document.querySelector('.filters')?.getBoundingClientRect().bottom ?? 0
    // En portrait, le conteneur lui-même n'a pas de boîte : on part de son contenu.
    const start = (results.current?.firstElementChild?.getBoundingClientRect().top ?? 0) + scrollY - bar
    if (scrollY > start) scrollTo(0, start)
  }, [filter])

  // Le présentoir tient dans l’écran : c’est lui qui se balaie, pas la page.
  const fit = look !== 'table' && recipes.length > 0

  async function tryExamples() {
    setSeeding(true)
    try {
      await addStarterRecipes()
      toast('3 recettes d’exemple ajoutées')
    } catch { toast('Impossible d’ajouter les exemples.') } finally { setSeeding(false) }
  }

  const railKey = `${filter.category ?? ''}/${filter.query}/${filter.favorites ? 'f' : ''}/${filter.quick ? 'q' : ''}/${filter.tag ?? ''}/${filter.sort}`

  return (
    <div className={fit ? 'screen home split fit' : 'screen home split'}>
      <Finder {...filtering} />
      <div className="shelf" ref={results}>
        {recipes.length ? <>
          {found.length
            ? look === 'table' ? <Table {...shelf} /> : <Rail key={railKey} name={railKey} fashion={look === 'fashion'} {...shelf} />
            : (
              <div className="empty-filter">
                <p>Aucune recette ici. Change de filtre ou efface la recherche.</p>
                <button className="link" onClick={() => filtering.change({ query: '', category: null, favorites: false, quick: false, tag: null })}>Tout afficher</button>
              </div>
            )}
          {!fit && <Link className="link" to="/nouvelle" viewTransition>Écrire une recette à la main</Link>}
        </> : (
          <section className="card welcome">
            <p className="lead">Ton livre est vide. Importe une recette depuis un site, une photo ou un texte, ou écris-la toi-même.</p>
            <p className="soft">Découvre le recalcul des quantités, le mode cuisine avec minuteurs et les assiettes en relief en un clic.</p>
            <button className="button" onClick={tryExamples} disabled={seeding}>{seeding ? 'Ajout…' : 'Essayer avec 3 recettes d’exemple'}</button>
            <Link className="button plain" to="/nouvelle" viewTransition>Écrire une recette</Link>
            {!getLink() && <Link className="button plain" to="/reglages" viewTransition>Relier la base familiale</Link>}
          </section>
        )}
      </div>
      {opened && <Peek key={opened.id} recipe={opened} from={open.card} onClose={() => setOpen(null)} />}
    </div>
  )
}
