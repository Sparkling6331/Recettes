import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db.ts'
import Pantry from '../components/Pantry.tsx'
import { unpack, rank, generate, needs, reconcile, type FamilyRow } from '../family.ts'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Back from '../components/Back.tsx'
import { useLibrary } from '../library.ts'
import { normalize } from '../text.ts'
import { confirm, toast } from '../messages.ts'
import { saveFile } from '../share.ts'
import { editShopping, formatShoppingAmount } from '../shopping.ts'
import { dayKey, weekOf, reminder, type Week, type Meal } from '../planner.ts'
import type { Recipe } from '../types.ts'
import { MAX_SERVINGS } from '../quantities.ts'

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
export default function Planner() {
  const { recipes } = useLibrary()
  const [offset, move] = useState(0)
  const [today] = useState(() => new Date())
  const days = weekOf(today,offset)
  const rows = useLiveQuery(()=>db.family.toArray())
  const {meals,stock} = useMemo(()=>unpack(rows ?? []),[rows])
  const [persons,setPersons] = useState(4)
  const [limit,setLimit] = useState(0)
  const [missing,setMissing] = useState(-1)
  const [legacy,setLegacy] = useState(()=>!!(localStorage.getItem('recettes.weeks') || localStorage.getItem('recettes.stock')))
  const [hours,setHours] = useState(2)
  const [query,search] = useState('')
  const [choice,choose] = useState('')
  const key = dayKey(days[0])
  const [now] = useState(() => dayKey(today))
  const week = Object.fromEntries(Object.entries(meals).filter(([id])=>id>=key && id.slice(0,10)<=dayKey(days[6])))
  const incoming = needs(week,recipes,stock,now)
  const matches = useMemo(()=>recipes.filter(r => query.split(',').map(normalize).filter(Boolean).every(q =>
    r.ingredients.some(i => normalize(i.name+' '+i.plural).includes(q)))),[recipes,query])
  const top = [...recipes].sort((a,b) => (b.cookedCount ?? 0)-(a.cookedCount ?? 0))
  const ranked = useMemo(()=>rank(matches,stock,now),[matches,stock,now])
  async function importOld(){
    if(!await confirm('Partager les anciennes données ?', 'Les repas libres seront remplis et les anciennes réserves seront ajoutées à la base familiale.', 'Partager')) return
    const list:FamilyRow[] = []
    for(const entries of Object.values(read<Record<string,Week>>('recettes.weeks',{}))){
      for(const [id,meal] of Object.entries(entries)) if(!meals[id]) list.push({id,meal})
    }
    for(const name of read('recettes.stock','').split(',').map(s=>s.trim()).filter(Boolean)){
      const id = crypto.randomUUID()
      list.push({id,stock:{id,name,place:'Placard',unit:'',qty:null,expiry:''}})
    }
    if(list.length) await db.family.bulkPut(list)
    localStorage.removeItem('recettes.weeks')
    localStorage.removeItem('recettes.stock')
    setLegacy(false)
  }
  async function update(id:string, meal?:Meal) {
    if(meal) await db.family.put({id,meal})
    else await db.family.delete(id)
  }
  async function tomorrow(d:Date,slot:string,meal:Meal){
    const next = new Date(d)
    next.setDate(next.getDate()+1)
    const id = dayKey(next)+'T12:00'
    if(!await confirm('Prévoir les restes demain midi ?', 'Doubler les portions de ce repas et réserver la moitié pour le lendemain, sans ajouter deux fois les ingrédients.', 'Prévoir')) return
    await db.transaction('rw',db.family,async()=>{
      const current = await db.family.get(slot)
      if(!current || !('meal' in current) || current.meal.id!==meal.id || current.meal.servings!==meal.servings || current.meal.leftover || await db.family.get(id)){
        toast('Le planning a changé. Vérifie les deux repas.')
        return
      }
      await db.family.bulkPut([{id:slot,meal:{...meal,servings:meal.servings*2}},{id,meal:{...meal,leftover:true}}])
    })
  }
  async function fill() {
    const list = generate(days,week,recipes,stock,persons,limit,now)
    if(!list.length) return toast('Aucun créneau libre ou aucune recette compatible')
    if(await confirm('Compléter la semaine ?',list.length+' repas seront ajoutés aux créneaux libres à partir d’aujourd’hui.', 'Générer')) {
      await db.transaction('rw',db.family,async()=>{
        for(const row of list) if(!await db.family.get(row.id)) await db.family.add(row)
      })
    }
  }
  async function add() {
    if (!await confirm('Ajouter les courses ?', 'Remplacer les besoins de cette semaine, après déduction des réserves ? Les achats manuels restent séparés. Une quantité modifiée sera à cocher de nouveau.', 'Ajouter')) return
    try {
      await editShopping(items => reconcile(items,incoming,key))
      toast('Courses ajoutées')
    } catch { toast('Impossible de modifier la liste') }
  }
  function suggest() {
    const eligible = ranked.filter(x=>missing<0 || x.missing.length<=missing).map(x=>x.recipe)
    if (!eligible.length) return toast('Aucune recette compatible')
    const pool = eligible.filter(r => eligible.length === 1 || r.id !== choice)
    choose(pick(pool,today))
  }
  const date = (d:Date) => d.toLocaleDateString('fr',{day:'numeric', month:'short'})
  if (!rows) return <div className="screen"><h1>Menus</h1></div>
  return <div className="screen planner">
    <Back /><h1>Menus</h1>
    <p className="soft">Menus et réserves partagés avec les appareils reliés à la base familiale.</p>
    {legacy && <button className="button plain" onClick={importOld}>Reprendre mes anciens menus et réserves</button>}
    <Pantry stock={stock}/>
    <section className="card">
      <h2>On mange quoi ce soir ?</h2>
      <label>Ingrédients recherchés
        <input placeholder="Tomate, ail…" value={query} onChange={e => {search(e.target.value); choose('')}} />
      </label>
      <button className="button" disabled={!matches.length} onClick={suggest}>Surprends-moi</button>
      {!matches.length && <p>Aucune recette compatible.</p>}
      <label>Selon les réserves<select value={missing} onChange={e=>{setMissing(+e.target.value);choose('')}}>
        <option value="-1">Toutes les recettes</option><option value="0">Tout est disponible</option><option value="1">Un manque maximum</option><option value="2">Deux manques maximum</option>
      </select></label>
      {(choice || query || missing>=0 || stock.length>0) && <div className="rankings">
      {ranked.filter(x=>(!choice || x.recipe.id===choice) && (missing<0 || x.missing.length<=missing)).map(x=><div key={x.recipe.id}>
        <Link className="link" to={'/r/'+x.recipe.id}>{x.recipe.title}</Link>
        <p>{x.score} % disponibles · {x.recipe.servings} pers.</p>
        {!!x.missing.length && <small>Il manque {x.missing.map(i=>i.name).join(', ')}</small>}
        {x.expiry && <p>À utiliser avant le {x.expiry.split('-').reverse().join('/')}</p>}
      </div>)}
      {!ranked.some(x=>missing<0 || x.missing.length<=missing) && <p>Aucune recette avec ces réserves.</p>}
      </div>}
    </section>
    <div className="bar">
      <button className="ghost" aria-label="Semaine précédente" onClick={() => move(offset-1)}>←</button>
      <h2>{date(days[0])} – {date(days[6])}</h2>
      <button className="ghost" aria-label="Semaine suivante" onClick={() => move(offset+1)}>→</button>
    </div>
    <section className="card">
      <h2>Compléter les cases libres</h2>
      <p>Priorité aux réserves, puis aux dates proches. Chaque recette est utilisée une fois avant de se répéter.</p>
      <div className="pair">
        <label>Convives<select value={persons} onChange={e=>setPersons(+e.target.value)}>{Array.from({length:MAX_SERVINGS},(_,j)=><option key={j}>{j+1}</option>)}</select></label>
        <label>Durée<select value={limit} onChange={e=>setLimit(+e.target.value)}><option value="0">Libre</option>{[15,30,45,60,90].map(t=><option key={t} value={t}>{t} min</option>)}</select></label>
      </div>
      <button className="button" onClick={fill}>Générer ma semaine</button>
    </section>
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
          {recipe && <label className="tick"><input type="checkbox" checked={!!meal.leftover} onChange={e=>update(slot,{...meal,leftover:e.target.checked})}/>Restes déjà préparés · hors courses</label>}
          {recipe && <div className="bar">
            <label>Personnes
              <select value={meal.servings} onChange={e => update(slot,{...meal,servings:+e.target.value})}>
                {Array.from({length:MAX_SERVINGS},(_,j) => <option key={j}>{j+1}</option>)}
              </select>
            </label>
            <Link className="link" to={'/r/'+recipe.id}>Recette</Link>
            <button className="ghost" onClick={() => saveFile(new File([reminder(slot,recipe.title,hours)],'repas.ics',{type:'text/calendar'}))}>Rappel</button>
          </div>}
          {recipe && !meal.leftover && meal.servings*2<=MAX_SERVINGS && !meals[dayKey(new Date(d.getFullYear(),d.getMonth(),d.getDate()+1))+'T12:00'] &&
            <button className="link" onClick={()=>tomorrow(d,slot,meal)}>Prévoir aussi pour demain midi</button>}
        </div>
      })}
    </section>)}
    <section className="card">
      <h2>Courses de la semaine</h2>
      <p>Après changement des menus ou du stock, actualise la liste ici. Les articles de cette semaine seront remplacés sans cumul.</p>
      {incoming.map(i=><p key={i.key}>{i.name} · {formatShoppingAmount(i) || 'à volonté'}</p>)}
      {!incoming.length && <p>Rien à acheter</p>}
      <button className="button" onClick={add}>Ajouter aux courses</button>
      <Link to="/courses" className="button plain">Voir les courses</Link>
    </section>
    <section className="card">
      <h2>En famille</h2>
      <p>{recipes.length} recettes · {recipes.filter(r => r.favorite).length} favoris · {recipes.reduce((a,r) => a+(r.cookedCount ?? 0),0)} cuissons</p>
      {top.filter(r => r.cookedCount).slice(0,5).map(r => <p key={r.id}>{r.title} · {r.cookedCount} fois</p>)}
    </section>
  </div>
}

function pick(pool:Recipe[],today:Date){
    const score = (r: Recipe) => (r.favorite ? 2 : 1) *
      (r.lastCookedAt && +today-r.lastCookedAt < 604800000 ? 0.2 : 1)
    let draw = Math.random()*pool.reduce((a,r) => a+score(r),0)
    return pool.find(r => (draw -= score(r)) <= 0)?.id ?? ''
}
