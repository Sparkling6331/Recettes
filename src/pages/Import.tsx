import WebImport from '../components/WebImport.tsx'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Back from '../components/Back.tsx'
import RecipeForm from '../components/RecipeForm.tsx'
import SaveBar, { IssueList } from '../components/SaveBar.tsx'
import { db } from '../db.ts'
import { carryPhotos, replaceRecipe } from '../edit.ts'
import { buildFixRequest, buildRequest, check, readReply, writeReply, type Glasses, type Issue, type Unread } from '../importFormat.ts'
import { useLibrary } from '../library.ts'
import { ask, confirm, toast } from '../messages.ts'
import { normalize } from '../text.ts'
import type { Recipe } from '../types.ts'
import { useDraft } from '../useDraft.ts'

/** `touched` : corrigée à la main depuis la lecture ou la dernière demande de correction. */
interface Draft { text: string; recipe: Recipe | null; unread: Unread[]; glasses?: Glasses | null; mixed?: string | null; touched: boolean }

const count = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

export default function ImportPage() {
  const navigate = useNavigate(), { recipes, categories } = useLibrary()
  const { value, change, finish, drop } = useDraft<Draft>('import', () => ({ text: '', recipe: null, unread: [], touched: false }))
  const [error, setError] = useState('')
  /** Texte à copier à la main quand le téléphone refuse la copie. */
  const [byHand, setByHand] = useState('')
  useEffect(() => { document.title = 'Importer · Recettes' }, [])
  const recipe = value?.recipe ?? null
  const unread = value?.unread
  const issues = useMemo((): Issue[] => {
    if (!recipe) return []
    const lost = recipe.ingredients.flatMap((ing, i): Issue[] => {
      const said = ing.qty === null && unread?.find(u => u.ing === ing.id)?.said
      return said ? [{ level: 'warn', field: `ingredients.${i}.qty`, message: `${ing.plural || ing.name} : quantité « ${said} » illisible, comptée « à volonté »` }] : []
    })
    return [...check(recipe), ...lost]
  }, [recipe, unread])

  async function copy(text: string, done: string) {
    try { await navigator.clipboard.writeText(text); setByHand(''); toast(done) } catch { setByHand(text) }
  }

  async function verify(text: string) {
    const reply = readReply(text, categories)
    setError(reply.error ?? '')
    if (reply.recipe && recipe && value?.touched
      && !await confirm('Remplacer la recette ci-dessous ?', 'Tes corrections à la main seront perdues. Les photos restent.', 'Remplacer')) return
    change(d => (reply.recipe ? { text, recipe: d.recipe ? carryPhotos(d.recipe, reply.recipe) : reply.recipe, unread: reply.unread, glasses: reply.glasses, mixed: reply.mixed, touched: false } : { ...d, text }))
  }

  async function paste() {
    let text
    try { text = await navigator.clipboard.readText() } catch { setError('Le téléphone n’a pas laissé lire le texte copié. Colle-le dans la zone ci-dessous.'); return }
    verify(text)
  }

  async function save() {
    let saved = recipe!
    const twin = recipes.find(r => r.id !== saved.id && normalize(r.title) === normalize(saved.title))
    if (twin) {
      const answer = await ask({
        title: 'Cette recette existe déjà', text: `« ${twin.title} » est dans ton livre. La remplacer garde ses photos et ses notes.`,
        choices: [{ value: 'replace', label: 'La remplacer', kind: 'main' }, { value: 'both', label: 'Garder les deux' }],
      })
      if (!answer) return
      if (answer.choice === 'replace') saved = replaceRecipe(twin, saved)
    }
    try { await db.recipes.put(saved) } catch { toast('Enregistrement impossible sur cet appareil. Ta saisie est gardée.'); return }
    await finish()
    navigate(`/r/${saved.id}`, { replace: true, viewTransition: true })
  }

  async function restart() {
    if (!await confirm('Recommencer ?', 'Le texte collé et tes corrections seront perdus.', 'Recommencer')) return
    setError('')
    await drop()
  }

  if (!value) return null
  return (
    <div className="screen editor">
      <Back />
      <h1>Importer une recette</h1>
      {!recipe && <WebImport accept={r=>{setError(''); change(d=>d.recipe?d:{...d,recipe:r,unread:[],touched:true}); toast('Vérifie les portions et choisis une catégorie'); requestAnimationFrame(()=>document.querySelector('.editor section[aria-live]')?.scrollIntoView())}}/>}
      <Link className="link" to="/nouvelle" viewTransition>Écrire une recette à la main</Link>
      <section className="card">
        <h2>1. Copie la demande</h2>
        <p>Elle dit à l’IA comment présenter la recette.</p>
        <button className="button" onClick={() => copy(buildRequest(categories.map(c => c.name)), 'Demande copiée')}>Copier la demande</button>
      </section>
      <section className="card">
        <h2>2. Demande à Claude ou ChatGPT</h2>
        <p>Colle la demande, puis ajoute le lien, la photo ou le texte d’une recette. Si l’IA ne peut pas ouvrir le lien, colle le texte de la page.</p>
        <div className="row">
          <a className="link" href="https://claude.ai/new" target="_blank" rel="noreferrer">Ouvrir Claude</a>
          <a className="link" href="https://chatgpt.com/" target="_blank" rel="noreferrer">Ouvrir ChatGPT</a>
        </div>
      </section>
      <section className="card">
        <h2>3. Colle la réponse</h2>
        <button className="button" onClick={paste}>Coller</button>
        <textarea rows={3} aria-label="Réponse de l’IA" placeholder="Ou colle-la ici" value={value.text} onChange={e => { const text = e.target.value; setError(''); change(d => ({ ...d, text })) }} autoCapitalize="off" spellCheck={false} />
        {value.text.trim() && <button className="button plain" onClick={() => verify(value.text)}>Vérifier</button>}
        {error && <p className="bad" role="alert">{error}</p>}
      </section>
      {byHand && <section className="card"><label htmlFor="by-hand">Copie ce texte à la main</label><textarea id="by-hand" rows={5} readOnly value={byHand} onFocus={e => e.target.select()} /></section>}

      {recipe && <>
        <section className="card" aria-live="polite">
          <h2>4. Vérifie</h2>
          <p>{count(recipe.ingredients.length, 'ingrédient')} et {count(recipe.steps.length, 'étape')}.{!issues.length && ' Rien ne manque.'}</p>
          {value.glasses?.count === recipe.servings && <p className="soft">Nombre de personnes calculé d’après le volume : {value.glasses.count} {value.glasses.count > 1 ? 'verres' : 'verre'} de {value.glasses.cl} cl environ. Change-le ci-dessous si tes verres sont différents.</p>}
          {value.mixed && value.mixed === recipe.steps[0]?.text && <p className="soft">La réponse ne contenait aucune étape : l’app en a écrit une simple. Vérifie-la ci-dessous.</p>}
          <IssueList issues={issues} />
          {issues.length > 0 && <>
            <p className="soft">Corrige ci-dessous, ou demande à l’IA. Seuls les points en rouge empêchent d’enregistrer.</p>
            <button className="button plain" onClick={() => { copy(buildFixRequest(issues, writeReply(recipe, categories)), 'Demande de correction copiée'); change(d => ({ ...d, touched: false })) }}>Copier la demande de correction</button>
          </>}
          <button className="link" onClick={restart}>Recommencer</button>
        </section>
        <RecipeForm key={recipe.id} value={recipe} issues={issues} onChange={edit => change(d => ({ ...d, recipe: d.recipe && edit(d.recipe), touched: true }))} />
        <SaveBar issues={issues} onSave={save} />
      </>}
    </div>
  )
}
