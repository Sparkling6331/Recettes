import { useMemo, useRef, useState } from 'react'
import { addUse, emptyIngredient, emptyStep, moved, removeIngredient, removeUse, restShare } from '../edit.ts'
import { asUnit, COSTS, DIFFICULTIES, type Issue } from '../importFormat.ts'
import { useLibrary } from '../library.ts'
import { confirm } from '../messages.ts'
import { duration, phrase, scaled } from '../quantities.ts'
import { allTags } from '../search.ts'
import { normalize } from '../text.ts'
import type { Ingredient, Recipe, Step, Use } from '../types.ts'
import { ChoiceField, NumberField, TextField } from './fields.tsx'
import PhotoStrip from './PhotoStrip.tsx'
import StepText from './StepText.tsx'

type Edit = (change: (recipe: Recipe) => Recipe) => void
interface Props { value: Recipe; issues: Issue[]; onChange: Edit }

const UNITS = ['g', 'kg', 'ml', 'cl', 'l', 'c. à s.', 'c. à c.', 'pincée', 'sachet', 'tranche', 'feuille', 'botte']
const TAG_HINTS = ['Rapide', 'Végétarien', 'Sans gluten', 'Été', 'Hiver', 'Batch cooking']
const minutes = (n: number | null) => (n !== null && n >= 60 ? duration(n) : 'en minutes')

export default function RecipeForm({ value, issues, onChange }: Props) {
  const { categories, recipes } = useLibrary()
  const set = (fields: Partial<Recipe>) => onChange(r => ({ ...r, ...fields }))
  const preview = useMemo(() => scaled({ ...value, servings: value.servings || 1 }, value.servings || 1), [value])
  const suggestions = useMemo(() => [...new Map([...allTags(recipes), ...TAG_HINTS].map(t => [normalize(t), t])).values()], [recipes])
  return (
    <div className="form">
      <div data-field="title"><TextField label="Titre" value={value.title} onChange={title => set({ title })} /><Problems at="title" issues={issues} /></div>
      <div data-field="category" className="field">
        <label htmlFor="category">Catégorie</label>
        <select id="category" value={value.category} onChange={e => set({ category: e.target.value })}>
          <option value="">À choisir</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Problems at="category" issues={issues} />
      </div>
      <div data-field="servings"><NumberField label="Nombre de personnes" integer value={value.servings || null} onChange={n => set({ servings: Math.min(n ?? 0, 100) })} /><Problems at="servings" issues={issues} /></div>
      <div data-field="difficulty"><ChoiceField label="Difficulté" options={DIFFICULTIES} value={value.difficulty} onChange={difficulty => set({ difficulty })} /><Problems at="difficulty" issues={issues} /></div>
      <div data-field="cost"><ChoiceField label="Coût par personne" options={COSTS} value={value.cost} onChange={cost => set({ cost })} /><Problems at="cost" issues={issues} /></div>
      <div className="trio">
        <div data-field="prep"><NumberField label="Préparation" integer hint={minutes(value.prep)} value={value.prep} onChange={prep => set({ prep })} /></div>
        <div data-field="cook"><NumberField label="Cuisson" integer hint={minutes(value.cook)} value={value.cook} onChange={cook => set({ cook })} /></div>
        <div data-field="rest"><NumberField label="Repos" integer hint={minutes(value.rest)} value={value.rest} onChange={rest => set({ rest })} /></div>
      </div>
      {['prep', 'cook', 'rest'].map(at => <Problems key={at} at={at} issues={issues} />)}
      <TextField label="Source" value={value.source} onChange={source => set({ source })} placeholder="Lien, livre, personne" />
      <TagsField tags={value.tags ?? []} suggestions={suggestions} onChange={tags => set({ tags: tags.length ? tags : undefined })} />
      <div className="field"><span className="label">Photos</span><PhotoStrip ids={value.photos} cover onChange={edit => onChange(r => ({ ...r, photos: edit(r.photos) }))} /></div>

      <section data-field="ingredients">
        <h2>Ingrédients</h2>
        <Problems at="ingredients" issues={issues} />
        {value.ingredients.map((ing, i) => <IngredientCard key={ing.id} ing={ing} index={i} count={value.ingredients.length} recipe={value} issues={issues} onChange={onChange} />)}
        <button type="button" className="button plain" onClick={() => onChange(r => ({ ...r, ingredients: [...r.ingredients, emptyIngredient()] }))}>+ Ingrédient</button>
      </section>

      <section data-field="steps">
        <h2>Étapes</h2>
        <Problems at="steps" issues={issues} />
        {value.steps.map((step, i) => (
          <StepCard key={step.id} step={step} index={i} recipe={value} issues={issues} onChange={onChange}
            preview={step.uses.length ? <p className="preview"><StepText segments={preview.steps[i]} /></p> : null} />
        ))}
        <button type="button" className="button plain" onClick={() => onChange(r => ({ ...r, steps: [...r.steps, emptyStep()] }))}>+ Étape</button>
      </section>
    </div>
  )
}

function Problems({ at, issues }: { at: string; issues: Issue[] }) {
  return issues.filter(i => i.field === at).map(i => <p key={i.message} className={i.level === 'block' ? 'bad' : 'todo'}>{i.message}</p>)
}

function Order({ index, count, name, move, remove }: { index: number; count: number; name: string; move: (by: number) => void; remove: () => void }) {
  return (
    <div className="row">
      <button type="button" className="link" disabled={index === 0} onClick={() => move(-1)} aria-label={`Monter ${name}`}>Monter</button>
      <button type="button" className="link" disabled={index === count - 1} onClick={() => move(1)} aria-label={`Descendre ${name}`}>Descendre</button>
      <button type="button" className="link danger" onClick={remove} aria-label={`Retirer ${name}`}>Retirer</button>
    </div>
  )
}

function IngredientCard({ ing, index, count, recipe, issues, onChange }: { ing: Ingredient; index: number; count: number; recipe: Recipe; issues: Issue[]; onChange: Edit }) {
  const [startOpen] = useState(!ing.name)
  const set = (fields: Partial<Ingredient>) => onChange(r => ({ ...r, ingredients: r.ingredients.map(x => (x.id === ing.id ? { ...x, ...fields } : x)) }))
  const field = `ingredients.${index}`, own = issues.filter(i => i.field.startsWith(`${field}.`))
  const name = ing.name || `l’ingrédient ${index + 1}`

  async function remove() {
    const used = recipe.steps.some(s => s.uses.some(u => u.ing === ing.id))
    if (used && !await confirm(`Retirer ${name} ?`, 'Il sera aussi retiré des étapes qui l’utilisent.', 'Retirer')) return
    onChange(r => removeIngredient(r, ing.id))
  }

  return (
    <details className="card" open={startOpen} data-field={field}>
      <summary>{ing.name || ing.plural ? phrase(ing, ing.qty) : 'Nouvel ingrédient'}{own.some(i => i.level === 'block') && <em className="flag"> à corriger</em>}</summary>
      <Problems at={`${field}.name`} issues={issues} />
      <div className="duo">
        {/* Le pluriel suit le nom tant qu'il n'a pas été changé à part. */}
        <TextField label="Nom" value={ing.name} onChange={n => set({ name: n, ...(ing.plural === ing.name && { plural: n }) })} autoCapitalize="off" />
        <TextField label="Au pluriel" value={ing.plural} onChange={plural => set({ plural })} autoCapitalize="off" />
      </div>
      <div className="duo">
        <NumberField label="Quantité" hint="vide : à volonté" value={ing.qty} onChange={n => set({ qty: n || null })} />
        <TextField label="Unité" value={ing.unit} onChange={unit => set({ unit })} onBlur={() => set({ unit: asUnit(ing.unit) })} list="units" autoCapitalize="off" placeholder="à la pièce" />
      </div>
      <datalist id="units">{UNITS.map(u => <option key={u} value={u} />)}</datalist>
      <label className="check"><input type="checkbox" checked={ing.whole} onChange={e => set({ whole: e.target.checked })} />Ne se coupe pas, comme les œufs</label>
      <Problems at={`${field}.qty`} issues={issues} />
      <Problems at={`${field}.share`} issues={issues} />
      <Problems at={`${field}.unused`} issues={issues} />
      <details className="more">
        <summary>Poids et valeurs nutritives</summary>
        <p className="soft">Pour toute la quantité ci-dessus. Utiles seulement pour l’app Manger.</p>
        <div className="duo">
          <NumberField label="Poids (g)" value={ing.grams} onChange={grams => set({ grams })} />
          <NumberField label="Calories" value={ing.kcal} onChange={kcal => set({ kcal })} />
        </div>
        <div className="trio">
          <NumberField label="Protéines" value={ing.protein} onChange={protein => set({ protein })} />
          <NumberField label="Lipides" value={ing.fat} onChange={fat => set({ fat })} />
          <NumberField label="Glucides" value={ing.carbs} onChange={carbs => set({ carbs })} />
        </div>
      </details>
      <Problems at={`${field}.grams`} issues={issues} />
      <Order index={index} count={count} name={name} remove={remove} move={by => onChange(r => ({ ...r, ingredients: moved(r.ingredients, index, by) }))} />
    </details>
  )
}

function StepCard({ step, index, recipe, issues, preview, onChange }: { step: Step; index: number; recipe: Recipe; issues: Issue[]; preview: React.ReactNode; onChange: Edit }) {
  const text = useRef<HTMLTextAreaElement>(null)
  const field = `steps.${index}`, name = `l’étape ${index + 1}`
  const set = (fields: Partial<Step>) => onChange(r => ({ ...r, steps: r.steps.map(s => (s.id === step.id ? { ...s, ...fields } : s)) }))
  const named = recipe.ingredients.filter(i => i.name.trim())

  async function remove() {
    if (step.text.trim() && !await confirm(`Retirer ${name} ?`, 'Ses notes resteront visibles en bas de la recette.', 'Retirer')) return
    onChange(r => ({ ...r, steps: r.steps.filter(s => s.id !== step.id) }))
  }

  return (
    <div className="card" data-field={field}>
      <h3>Étape {index + 1}</h3>
      <textarea ref={text} rows={3} aria-label={`Texte de ${name}`} value={step.text} onChange={e => set({ text: e.target.value })} />
      <Problems at={`${field}.text`} issues={issues} />
      {preview}
      <select aria-label={`Ajouter une quantité à ${name}`} value="" disabled={!named.length}
        onChange={e => { const ing = e.target.value; onChange(r => addUse(r, index, ing, text.current?.selectionStart ?? step.text.length)) }}>
        <option value="">+ Quantité d’un ingrédient</option>
        {named.map(i => <option key={i.id} value={i.id}>{i.plural || i.name}</option>)}
      </select>
      {step.uses.length > 0 && <ul className="uses-edit">{step.uses.map((use, k) => <UseRow key={`${use.ing}-${k}`} use={use} at={{ step: index, use: k }} recipe={recipe} onChange={onChange} />)}</ul>}
      <Problems at={`${field}.uses`} issues={issues} />
      <NumberField label="Minuteur" hint={minutes(step.minutes)} integer value={step.minutes} onChange={n => set({ minutes: n || null })} />
      <PhotoStrip ids={step.photos} onChange={edit => onChange(r => ({ ...r, steps: r.steps.map(s => (s.id === step.id ? { ...s, photos: edit(s.photos) } : s)) }))} />
      <Order index={index} count={recipe.steps.length} name={name} remove={remove} move={by => onChange(r => ({ ...r, steps: moved(r.steps, index, by) }))} />
    </div>
  )
}

const SHARES: [string, number][] = [['Tout', 1], ['La moitié', 1 / 2], ['Un tiers', 1 / 3], ['Deux tiers', 2 / 3], ['Un quart', 1 / 4], ['Trois quarts', 3 / 4]]

function UseRow({ use, at, recipe, onChange }: { use: Use; at: { step: number; use: number }; recipe: Recipe; onChange: Edit }) {
  const ing = recipe.ingredients.find(i => i.id === use.ing)
  const [other, setOther] = useState(false)
  const set = (fields: Partial<Use>) => onChange(r => ({ ...r, steps: r.steps.map((s, i) => (i !== at.step ? s : { ...s, uses: s.uses.map((u, k) => (k === at.use ? { ...u, ...fields } : u)) })) }))
  const known = SHARES.find(([, share]) => Math.abs(share - use.share) < 0.001), rest = restShare(recipe, use.ing, at)
  const custom = other || !known
  return (
    <li>
      <p><b className="qty">{`{${at.use + 1}}`}</b> {ing ? ing.plural || ing.name : 'Ingrédient absent de la liste'}</p>
      {ing && ing.qty !== null && (
        <div className="duo">
          <select aria-label="Part utilisée" value={custom ? 'other' : String(known![1])} onChange={e => {
            const v = e.target.value
            setOther(v === 'other')
            if (v === 'rest') set({ share: rest })
            else if (v !== 'other') set({ share: Number(v) })
          }}>
            {SHARES.map(([label, share]) => <option key={label} value={String(share)}>{label}</option>)}
            <option value="rest">Le reste</option>
            <option value="other">Une quantité précise</option>
          </select>
          {custom && <NumberField label={`Quantité${ing.unit ? ` (${ing.unit})` : ''}`} value={use.share * ing.qty} onChange={n => set({ share: (n ?? 0) / ing.qty! })} />}
        </div>
      )}
      <details className="more" open={!!use.label}>
        <summary>Nommer autrement ici</summary>
        <div className="duo">
          <TextField label="Par exemple « blanc »" value={use.label ?? ''} onChange={label => set({ label: label || undefined, labelPlural: use.labelPlural ?? '' })} autoCapitalize="off" />
          <TextField label="Et « blancs »" value={use.labelPlural ?? ''} onChange={labelPlural => set({ labelPlural })} autoCapitalize="off" />
        </div>
      </details>
      <button type="button" className="link" onClick={() => onChange(r => removeUse(r, at.step, at.use))}>Retirer de l’étape</button>
    </li>
  )
}

function TagsField({ tags, suggestions, onChange }: { tags: string[]; suggestions: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const has = (tag: string) => tags.some(t => normalize(t) === normalize(tag))

  function add(raw: string) {
    const clean = raw.replace(/^#+/, '').trim()
    if (!clean || has(clean)) return
    onChange([...tags, clean])
  }

  function submit() {
    const parts = draft.split(',').map(s => s.replace(/^#+/, '').trim()).filter(Boolean)
    if (!parts.length) return
    const next = [...tags]
    for (const p of parts) if (!next.some(t => normalize(t) === normalize(p))) next.push(p)
    onChange(next)
    setDraft('')
  }

  const unused = suggestions.filter(s => !has(s)).slice(0, 8)
  return (
    <div className="field tags-editor">
      <label htmlFor="recipe-tags">Étiquettes</label>
      {tags.length > 0 && (
        <div className="tag-pills">
          {tags.map(tag => (
            <button key={tag} type="button" className="tag-chip on" onClick={() => onChange(tags.filter(t => t !== tag))} aria-label={`Retirer ${tag}`}>
              #{tag} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      <div className="tag-add">
        <input
          id="recipe-tags"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); submit() } }}
          placeholder="Ex. Végétarien, Rapide, Hiver…"
        />
        <button type="button" className="button plain" onClick={submit} disabled={!draft.trim()}>Ajouter</button>
      </div>
      {unused.length > 0 && (
        <div className="tag-pills" aria-label="Suggestions d’étiquettes">
          {unused.map(s => (
            <button key={s} type="button" className="tag-chip" onClick={() => add(s)}>+ {s}</button>
          ))}
        </div>
      )}
    </div>
  )
}
