import { useState } from 'react'
import { Link } from 'react-router-dom'
import Finder from '../components/Finder.tsx'
import Peek from '../components/Peek.tsx'
import { Rail, Table } from '../components/Shelf.tsx'
import { getLook } from '../device.ts'
import { useFilter } from '../filter.ts'
import { useLibrary } from '../library.ts'
import { getLink } from '../sync/invitation.ts'

export default function Home() {
  const { recipes } = useLibrary(), filtering = useFilter(), { filter, found } = filtering
  const [look] = useState(getLook)
  const [open, setOpen] = useState<{ id: string; card: HTMLElement } | null>(null)
  const opened = open && recipes.find(r => r.id === open.id)
  const shelf = { items: found, onOpen: (r: { id: string }, card: HTMLElement) => setOpen({ id: r.id, card }) }

  // Le présentoir tient dans l’écran : c’est lui qui se balaie, pas la page.
  const fit = look !== 'table' && recipes.length > 0

  return (
    <div className={fit ? 'screen home split fit' : 'screen home split'}>
      <Finder {...filtering} />
      <div className="shelf">
        {recipes.length ? <>
          {found.length
            ? look === 'table' ? <Table {...shelf} /> : <Rail key={`${filter.category}/${filter.query}`} name={`${filter.category}/${filter.query}`} fashion={look === 'fashion'} {...shelf} />
            : <p>Aucune recette ici. Change de catégorie ou efface la recherche.</p>}
          {!fit && <Link className="link" to="/nouvelle" viewTransition>Écrire une recette à la main</Link>}
        </> : <>
          <p className="lead">Ton livre est vide. Importe une recette depuis un site, une photo ou un texte, ou écris-la toi-même.</p>
          <Link className="button plain" to="/nouvelle" viewTransition>Écrire une recette</Link>
          {!getLink() && <Link className="button plain" to="/reglages" viewTransition>Relier la base familiale</Link>}
        </>}
      </div>
      {opened && <Peek key={opened.id} recipe={opened} from={open.card} onClose={() => setOpen(null)} />}
    </div>
  )
}
