import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Back from '../components/Back.tsx'
import RecipeForm from '../components/RecipeForm.tsx'
import SaveBar from '../components/SaveBar.tsx'
import { db } from '../db.ts'
import { emptyRecipe } from '../edit.ts'
import { check } from '../importFormat.ts'
import { useLibrary } from '../library.ts'
import { confirm, toast } from '../messages.ts'
import type { Recipe } from '../types.ts'
import { useDraft } from '../useDraft.ts'

export default function EditPage() {
  const { id } = useParams(), { recipes } = useLibrary()
  const recipe = recipes.find(r => r.id === id)
  if (id && !recipe) return <div className="screen"><Back /><h1>Recette introuvable</h1></div>
  return <Editor key={id ?? 'new'} recipe={recipe} />
}

function Editor({ recipe }: { recipe?: Recipe }) {
  const navigate = useNavigate()
  const { value, restored, change, drop } = useDraft<Recipe>(`edit:${recipe?.id ?? 'new'}`, () => recipe ?? emptyRecipe())
  const issues = useMemo(() => (value ? check(value) : []), [value])

  async function save() {
    try { await db.recipes.put(value!) } catch { toast('Enregistrement impossible sur cet appareil. Ta saisie est gardée.'); return }
    await drop()
    if (recipe) navigate(-1)
    else navigate(`/r/${value!.id}`, { replace: true, viewTransition: true })
  }

  return (
    <div className="screen editor">
      <Back to={recipe ? `/r/${recipe.id}` : '/'} />
      <h1>{recipe ? 'Modifier' : 'Nouvelle recette'}</h1>
      {restored && (
        <div className="alert">
          <p>Ta saisie en cours a été retrouvée.</p>
          <button className="link" onClick={async () => { if (await confirm('Abandonner cette saisie ?', 'Les changements non enregistrés seront perdus.', 'Abandonner')) await drop() }}>Abandonner cette saisie</button>
        </div>
      )}
      {value && <><RecipeForm value={value} issues={issues} onChange={change} /><SaveBar issues={issues} onSave={save} /></>}
    </div>
  )
}
