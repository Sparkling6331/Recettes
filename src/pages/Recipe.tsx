import History from '../components/History.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Back from '../components/Back.tsx'
import Finder from '../components/Finder.tsx'
import Notes from '../components/Notes.tsx'
import PhotoStrip from '../components/PhotoStrip.tsx'
import Plate from '../components/Plate.tsx'
import StepText from '../components/StepText.tsx'
import { KEPT_DAYS, trashRecipe } from '../db.ts'
import { getView, setView, type View } from '../device.ts'
import { useFilter } from '../filter.ts'
import { editRecipe, setFavorite, useLibrary } from '../library.ts'
import { toManger } from '../mangerExport.ts'
import { ask, confirm, toast } from '../messages.ts'
import { groupNotes } from '../notes.ts'
import { duration, MAX_SERVINGS, scaled } from '../quantities.ts'
import { formatRecipeText, shareText } from '../share.ts'
import { addRecipeToShopping } from '../shopping.ts'
import { tintStyle } from '../tint.ts'
import type { Recipe } from '../types.ts'
import { useWide } from '../useWide.ts'

const TIMES = [['prep', 'Préparation', '#d33a24'], ['cook', 'Cuisson', '#f59a23'], ['rest', 'Repos', '#8d9bc4']] as const

export default function RecipePage() {
  const { id } = useParams(), recipe = useLibrary().recipes.find(r => r.id === id)
  const filtering = useFilter(), wide = useWide()
  if (recipe) return <div className="split">{wide && <Finder {...filtering} current={recipe.id} />}<Sheet key={recipe.id} recipe={recipe} /></div>
  return (
    <div className="screen">
      <Back />
      <h1>Recette introuvable</h1>
      <p>Elle a peut-être été supprimée, ou n’est pas encore arrivée sur cet appareil.</p>
    </div>
  )
}

/** L'assiette bascule vers l'arrière pendant qu'on fait défiler la fiche. `--tilt` va de 0 à 1. */
function useTilt() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    let frame = 0
    const place = () => { frame = 0; ref.current?.style.setProperty('--tilt', Math.min(1, Math.max(0, scrollY / 320)).toFixed(3)) }
    const ask = () => { frame ||= requestAnimationFrame(place) }
    place()
    addEventListener('scroll', ask, { passive: true })
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', ask) }
  }, [])
  return ref
}

/** Les hauteurs dont le style a besoin pour savoir si la colonne des ingrédients tient dans l'écran. */
function useAside() {
  const aside = useRef<HTMLDivElement>(null), list = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const column = aside.current!, section = list.current!
    const measure = () => {
      column.style.setProperty('--column', `${column.offsetHeight}px`)
      column.style.setProperty('--list', `${section.offsetHeight}px`)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(column)
    watch.observe(section)
    return () => watch.disconnect()
  }, [])
  return { aside, list }
}

function sourceLabel(url: string): string {
  try { return `${new URL(url).hostname.replace(/^www\./, '')} ↗` } catch { return url }
}

function Sheet({ recipe }: { recipe: Recipe }) {
  const navigate = useNavigate(), hero = useTilt(), { aside, list } = useAside()
  const { notes, categories } = useLibrary()
  const [view, keep] = useState<View>(() => getView(recipe.id))
  const [bumping, setBumping] = useState(false)
  const servings = view.servings ?? recipe.servings
  const amounts = useMemo(() => scaled(recipe, servings), [recipe, servings])
  const grouped = useMemo(() => groupNotes(recipe, notes), [recipe, notes])
  const change = (next: Partial<View>) => { const v = { ...view, ...next }; keep(v); setView(recipe.id, v) }
  const count = (n: number) => { setBumping(true); change({ servings: n === recipe.servings ? null : n }) }
  const toggle = (ing: string) => change({ checked: view.checked.includes(ing) ? view.checked.filter(x => x !== ing) : [...view.checked, ing] })

  useEffect(() => { document.title = `${recipe.title} · Recettes` }, [recipe.title])

  const known = TIMES.filter(([key]) => recipe[key])
  const total = TIMES.reduce((sum, [key]) => sum + (recipe[key] ?? 0), 0)

  async function toggleFavorite() {
    const next = !recipe.favorite
    await setFavorite(recipe.id, next)
    toast(next ? 'Ajoutée aux favoris' : 'Retirée des favoris')
  }

  async function addToShopping() {
    const { added, skipped } = await addRecipeToShopping(recipe, servings, view.checked)
    toast(skipped
      ? `${added} ${added > 1 ? 'ingrédients ajoutés' : 'ingrédient ajouté'} aux courses (${skipped} déjà cochés ignorés)`
      : `${added} ${added > 1 ? 'ingrédients ajoutés' : 'ingrédient ajouté'} aux courses`)
  }

  async function share() {
    const result = await shareText(recipe.title, formatRecipeText(recipe, servings))
    if (result === 'copied') toast('Recette copiée')
    else if (result === 'failed') toast('Partage impossible sur cet appareil.')
  }

  async function remove() {
    if (!await confirm('Supprimer cette recette ?', `Elle quittera le livre de toute la famille. Tu pourras la restaurer pendant ${KEPT_DAYS} jours, dans Réglages.`, 'Supprimer')) return
    await trashRecipe(recipe.id)
    navigate('/', { replace: true, viewTransition: true })
    toast('Recette mise à la corbeille')
  }

  async function copyForManger() {
    const { text, missing } = toManger(recipe)
    // Safari n'autorise la copie que juste après un appui : rien ne doit attendre avant elle.
    let choice = 'copy'
    if (missing.length) {
      const answer = await ask({
        title: 'Il manque des valeurs', text: `Poids ou valeurs nutritives à compléter : ${missing.join(', ')}. Sans elles, Manger comptera 0.`,
        choices: [{ value: 'fill', label: 'Compléter', kind: 'main' }, { value: 'copy', label: 'Copier quand même' }],
      })
      if (!answer) return
      choice = answer.choice
    }
    if (choice === 'fill') return navigate(`/modifier/${recipe.id}`, { viewTransition: true })
    try {
      await navigator.clipboard.writeText(text)
      toast('Copiée. Dans Manger, ouvre Recettes puis « Coller une recette ».')
    } catch { toast('Le téléphone a refusé la copie. Réessaie.') }
  }

  return (
    <div className="screen sheet tinted" style={tintStyle(recipe.id)}>
      <header className="hero tinted" ref={hero}>
        <div className="bar">
          <Back />
          <div className="head-actions">
            <button
              className="ghost fav-toggle"
              aria-pressed={!!recipe.favorite}
              aria-label={recipe.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              onClick={toggleFavorite}
            >
              {recipe.favorite ? '♥' : '♡'}
            </button>
            <Link className="ghost" to={`/modifier/${recipe.id}`} viewTransition>Modifier</Link>
          </div>
        </div>
        <Plate recipe={recipe} />
        <h1>{recipe.title}</h1>
        <p className="meta">
          <span>{categories.find(c => c.id === recipe.category)?.name ?? 'Sans catégorie'}</span>
          {total > 0 && <span>{duration(total)} en tout</span>}
          {(recipe.cookedCount ?? 0) > 0 && <span>Cuisinée {recipe.cookedCount} fois</span>}
          {recipe.tags?.map(tag => <span key={tag}>#{tag}</span>)}
        </p>
      </header>

      <div className="column aside" ref={aside}>
        <History recipe={recipe} />
        <dl className="facts">
          <div><dt>En action</dt><dd>{recipe.prep === null ? <Missing /> : duration(recipe.prep)}</dd></div>
          <div><dt>Difficulté</dt><dd>{recipe.difficulty ?? <Missing />}</dd></div>
          <div><dt>Coût</dt><dd>{recipe.cost ?? <Missing />}</dd></div>
        </dl>
        {known.length > 0 && (
          <div className="time">
            <div className="time-bar" aria-hidden="true">{known.map(([key, , color]) => <i key={key} style={{ flexGrow: recipe[key]!, background: color }} />)}</div>
            <p>{known.map(([key, label, color]) => <span key={key}><i style={{ background: color }} />{label} {duration(recipe[key]!)}</span>)}</p>
          </div>
        )}

        <PhotoStrip ids={recipe.photos} cover onChange={edit => editRecipe(recipe.id, r => { r.photos = edit(r.photos) })} />

        <section ref={list}>
          <div className="bar">
            <h2>Ingrédients</h2>
            <div className="pax" role="group" aria-label="Nombre de personnes">
              <button aria-label="Une personne de moins" disabled={servings <= 1} onClick={() => count(servings - 1)}>−</button>
              <output aria-label="Personnes">{servings}</output>
              <button aria-label="Une personne de plus" disabled={servings >= MAX_SERVINGS} onClick={() => count(servings + 1)}>+</button>
            </div>
          </div>
          <ul className="ingredients">
            {amounts.ingredients.map(({ id, amount, name }) => (
              <li key={id}><button aria-pressed={view.checked.includes(id)} onClick={() => toggle(id)}>
                <b key={amount} className={bumping ? 'bump' : ''}>{amount}</b><span>{name}</span>
              </button></li>
            ))}
          </ul>
          {recipe.ingredients.length > 0 && <button className="button plain sheet-shop" onClick={addToShopping}>+ Ajouter aux courses</button>}
          {view.checked.length > 0 && <button className="link" onClick={() => change({ checked: [] })}>Tout décocher</button>}
          {servings !== recipe.servings && <p className="soft">Recette prévue pour {recipe.servings}. Les temps et températures ne changent pas : surveille la cuisson et la taille du plat.</p>}
        </section>
      </div>

      <div className="column">
        <section>
          <h2>Préparation</h2>
          <ol className="steps">
            {recipe.steps.map((step, i) => (
              <li key={step.id}>
                <p><StepText segments={amounts.steps[i]} />{step.minutes ? <> <b className="minutes">{duration(step.minutes)}</b></> : null}</p>
                <div className="extras">
                  <PhotoStrip ids={step.photos} onChange={edit => editRecipe(recipe.id, r => { const s = r.steps.find(x => x.id === step.id); if (s) s.photos = edit(s.photos) })} />
                  <Notes recipeId={recipe.id} stepId={step.id} notes={grouped.byStep[step.id]} />
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2>Notes de la recette</h2>
          <Notes recipeId={recipe.id} stepId={null} notes={grouped.recipe} />
          {grouped.orphans.length > 0 && <><h3>Ancienne étape</h3><Notes recipeId={recipe.id} stepId={null} notes={grouped.orphans} readOnly /></>}
        </section>

        {recipe.source && <p className="soft source">Source : {/^https?:\/\//i.test(recipe.source) ? <a href={recipe.source} target="_blank" rel="noreferrer">{sourceLabel(recipe.source)}</a> : recipe.source}</p>}
        <div className="sheet-actions">
          <button className="button plain" onClick={share}>Partager</button>
          <button className="button plain" onClick={() => window.print()}>Imprimer</button>
          <button className="button plain" onClick={copyForManger}>Copier pour Manger</button>
        </div>
        <button className="link danger" onClick={remove}>Supprimer la recette</button>
      </div>
      {recipe.steps.length > 0 && (
        <div className="sheet-dock">
          <Link className="button" to={`/cuisine/${recipe.id}?p=${servings}&e=1`} state={{ sheet: true }} viewTransition>Cuisiner</Link>
        </div>
      )}
    </div>
  )
}

const Missing = () => <span className="missing">à compléter</span>
