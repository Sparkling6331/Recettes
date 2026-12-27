import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Back from '../components/Back.tsx'
import RecipeForm from '../components/RecipeForm.tsx'
import SaveBar from '../components/SaveBar.tsx'
import { emptyRecipe } from '../edit.ts'
import { check } from '../importFormat.ts'
import { useLibrary } from '../library.ts'
import { ask, confirm, toast } from '../messages.ts'
import { saveEdit } from '../saveEdit.ts'
import type { Recipe } from '../types.ts'
import { useDraft } from '../useDraft.ts'

/** `base` : la recette telle qu'elle était à l'ouverture, pour ne pas écraser ce qui change ailleurs pendant la saisie. */
interface Draft { base: Recipe | null; recipe: Recipe }

export default function EditPage() {
  const { id } = useParams()
  return <Editor key={id ?? 'new'} id={id} />
}

function Editor({ id }: { id?: string }) {
  const navigate = useNavigate(), current = useLibrary().recipes.find(r => r.id === id)
  const { value, ready, restored, change, finish, drop } = useDraft<Draft>(`edit:${id ?? 'new'}`, () =>
    current ? { base: current, recipe: current } : id ? null : { base: null, recipe: emptyRecipe() })
  const recipe = value?.recipe
  const issues = useMemo(() => (recipe ? check(recipe) : []), [recipe])
  const [saving, setSaving] = useState(false)
  useEffect(() => { document.title = id ? `Modifier · Recettes` : 'Nouvelle recette · Recettes' }, [id])

  async function save() {
    setSaving(true)
    try {
      let { recipe: saved, conflicts } = await saveEdit(value!.base, value!.recipe, null)
      if (!saved) {
        const answer = await ask({
          title: 'Cette recette a changé entre-temps', text: `Modifié aussi sur un autre écran ou un autre appareil : ${conflicts.join(', ')}. Le reste de tes changements est gardé.`,
          choices: [{ value: 'mine', label: 'Garder ma version', kind: 'main' }, { value: 'theirs', label: 'Garder l’autre version' }],
        })
        if (!answer) return
        ({ recipe: saved, conflicts } = await saveEdit(value!.base, value!.recipe, answer.choice as 'mine' | 'theirs'))
      }
      await finish()
      if (saved!.id === id) navigate(-1)
      else navigate(`/r/${saved!.id}`, { replace: true, viewTransition: true })
    } catch { toast('Enregistrement impossible sur cet appareil. Ta saisie est gardée.') } finally { setSaving(false) }
  }

  if (ready && !value) return <div className="screen"><Back /><h1>Recette introuvable</h1></div>
  return (
    <div className="screen editor">
      <Back to={current ? `/r/${id}` : '/'} />
      <h1>{id ? 'Modifier' : 'Nouvelle recette'}</h1>
      {id && ready && !current && !saving && <p className="alert">Cette recette a été supprimée entre-temps. Si tu enregistres, elle redevient une recette du livre.</p>}
      {restored && (
        <div className="alert">
          <p>Ta saisie en cours a été retrouvée.</p>
          <button className="link" onClick={async () => { if (await confirm('Abandonner cette saisie ?', 'Les changements non enregistrés seront perdus.', 'Abandonner')) await drop() }}>Abandonner cette saisie</button>
        </div>
      )}
      {recipe && <><RecipeForm value={recipe} issues={issues} onChange={edit => change(d => ({ ...d, recipe: edit(d.recipe) }))} /><SaveBar issues={issues} onSave={save} /></>}
    </div>
  )
}
