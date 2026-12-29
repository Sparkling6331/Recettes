import { useState } from 'react'
import { Link } from 'react-router-dom'
import Back from '../components/Back.tsx'
import { useLibrary } from '../library.ts'
import { normalize } from '../text.ts'
import { confirm, toast } from '../messages.ts'
import { saveFile } from '../share.ts'
import { editShopping, mergeShoppingItems } from '../shopping.ts'
import { dayKey, weekOf, shoppingFor, reminder, type Week, type Meal } from '../planner.ts'
import { MAX_SERVINGS } from '../quantities.ts'

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
function persist(key: string, value: unknown) {
  try { localStorage.setItem(key,JSON.stringify(value)) } catch { toast('Enregistrement impossible sur cet appareil') }
}

export default function Planner() {
  const { recipes } = useLibrary()
  const [offset, move] = useState(0)
  const [today] = useState(() => new Date())
  const days = weekOf(today,offset)
  const [plans,setPlans] = useState(() => read<Record<string,Week>>('recettes.weeks',{}))
  const [stock,setStock] = useState(() => read('recettes.stock',''))
  const [hours,setHours] = useState(2)
  const [query,search] = useState('')
  const [choice,choose] = useState('')
  const key = dayKey(days[0]), week = plans[key] ?? {}
  const ingredients = stock.split(',').map(normalize).filter(Boolean)
  const incoming = shoppingFor(week,recipes,ingredients)
  const matches = recipes.filter(r => query.split(',').map(normalize).filter(Boolean).every(q =>
    r.ingredients.some(i => normalize(i.name+' '+i.plural).includes(q))))
  const top = [...recipes].sort((a,b) => (b.cookedCount ?? 0)-(a.cookedCount ?? 0))
  function update(slot:string, meal?:Meal) {
    const next = {...week}
    if (meal) next[slot] = meal
    else delete next[slot]
    const all = {...plans,[key]:next}
    setPlans(all)
    persist('recettes.weeks',all)
  }
  async function add() {
    if (!await confirm('Ajouter les courses ?', 'Les quantités seront ajoutées à la liste familiale. Un deuxième ajout les cumule.', 'Ajouter')) return
    try {
      await editShopping(items => mergeShoppingItems(items,incoming))
      toast('Courses ajoutées')
    } catch { toast('Impossible de modifier la liste') }
  }
  function suggest() {
    const pool = matches.filter(r => matches.length === 1 || r.id !== choice)
    const score = (r: typeof recipes[number]) => (r.favorite ? 2 : 1) *
      (r.lastCookedAt && +today-r.lastCookedAt < 604800000 ? 0.2 : 1)
    let draw = Math.random()*pool.reduce((a,r) => a+score(r),0)
    choose(pool.find(r => (draw -= score(r)) <= 0)?.id ?? '')
  }
  const date = (d:Date) => d.toLocaleDateString('fr',{day:'numeric', month:'short'})
  return <div className="screen planner">
    <Back /><h1>Menus</h1>
    <section className="card">
      <h2>On mange quoi ce soir ?</h2>
      <label>Ingrédients recherchés
        <input placeholder="Tomate, ail…" value={query} onChange={e => {search(e.target.value); choose('')}} />
      </label>
      <button className="button" disabled={!matches.length} onClick={suggest}>Surprends-moi</button>
      {!matches.length && <p>Aucune recette compatible.</p>}
      {matches.filter(r => choice ? r.id === choice : !!query).map(r => <p key={r.id}>
        <Link className="link" to={'/r/'+r.id}>{r.title}</Link>
      </p>)}
    </section>
    <div className="bar">
      <button className="ghost" aria-label="Semaine précédente" onClick={() => move(offset-1)}>←</button>
      <h2>{date(days[0])} – {date(days[6])}</h2>
      <button className="ghost" aria-label="Semaine suivante" onClick={() => move(offset+1)}>→</button>
    </div>
    <p className="soft">Menus et réserves sur cet appareil. Les courses sont partagées.</p>
    <details className="card">
      <summary>Préparation et décongélation</summary>
      <label>Alerte avant le repas
        <select value={hours} onChange={e => setHours(+e.target.value)}>
          {[1,2,4,12,24].map(h => <option key={h} value={h}>{h} h avant</option>)}
        </select>
      </label>
      <p>Enregistre le fichier de chaque repas dans ton calendrier et vérifie que les alertes sont activées. Repas à 12 h ou 19 h.</p>
    </details>
    {days.map(d => <section key={dayKey(d)} className="card">
      <h2>{d.toLocaleDateString('fr',{weekday:'long',day:'numeric'})}</h2>
      {['Midi','Soir'].map((label,i) => {
        const slot = dayKey(d)+(i ? 'T19:00':'T12:00')
        const meal = week[slot], recipe = recipes.find(r => r.id === meal?.id)
        return <div key={slot}>
          <label>{label}
            <select value={meal?.id ?? ''} onChange={e => {
              const r = recipes.find(x => x.id === e.target.value)
              update(slot,r && {id:r.id, servings:r.servings})
            }}>
              <option value="">Libre</option>
              {meal && !recipe && <option value={meal.id}>Recette indisponible</option>}
              {recipes.map(r => <option value={r.id} key={r.id}>{r.title}</option>)}
            </select>
          </label>
          {recipe && <div className="bar">
            <label>Personnes
              <select value={meal.servings} onChange={e => update(slot,{...meal,servings:+e.target.value})}>
                {Array.from({length:MAX_SERVINGS},(_,j) => <option key={j}>{j+1}</option>)}
              </select>
            </label>
            <Link className="link" to={'/r/'+recipe.id}>Recette</Link>
            <button className="ghost" onClick={() => saveFile(new File([reminder(slot,recipe.title,hours)],'repas.ics',{type:'text/calendar'}))}>Rappel</button>
          </div>}
        </div>
      })}
    </section>)}
    <section className="card">
      <h2>Courses de la semaine</h2>
      <label>Déjà en réserve, noms exacts séparés par des virgules
        <input placeholder="Sel, poivre…" value={stock} onChange={e => {setStock(e.target.value);persist('recettes.stock',e.target.value)}} />
      </label>
      <p>{[...new Set(incoming.map(i => i.name))].join(', ') || 'Rien à acheter'}</p>
      <button className="button" disabled={!incoming.length} onClick={add}>Ajouter aux courses</button>
      <Link to="/courses" className="button plain">Voir les courses</Link>
    </section>
    <section className="card">
      <h2>En famille</h2>
      <p>{recipes.length} recettes · {recipes.filter(r => r.favorite).length} favoris · {recipes.reduce((a,r) => a+(r.cookedCount ?? 0),0)} cuissons</p>
      {top.filter(r => r.cookedCount).slice(0,5).map(r => <p key={r.id}>{r.title} · {r.cookedCount} fois</p>)}
    </section>
  </div>
}
