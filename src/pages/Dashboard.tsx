import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../db.ts'
import { unpack } from '../family.ts'
import { dayKey } from '../planner.ts'
import { useLibrary } from '../library.ts'
import Plate from '../components/Plate.tsx'

const widgets = ['À table','À utiliser bientôt','Mes favoris','Dernières recettes','Courses']
export default function Dashboard(){
  const {recipes} = useLibrary()
  const rows = useLiveQuery(()=>db.family.toArray())
  const {meals,stock} = unpack(rows ?? [])
  const count = useLiveQuery(()=>db.shopping.filter(i=>!i.checked).count())
  const [start,setStart] = useState(()=>localStorage.getItem('recettes.start')==='today')
  const [blocks,set] = useState<string[]>(()=>JSON.parse(localStorage.getItem('recettes.blocks') ?? 'null') ?? widgets)
  function save(next:string[]){
    set(next)
    localStorage.setItem('recettes.blocks',JSON.stringify(next))
  }
  const date = new Date(), today = dayKey(date)
  const title = date.toLocaleDateString('fr',{weekday:'long',day:'numeric',month:'long'})
  date.setDate(date.getDate()+3)
  const soon = stock.filter(s=>s.expiry && s.expiry<=dayKey(date))
  const recent = [...recipes].sort((a,b)=>(b.updatedAt ?? 0)-(a.updatedAt ?? 0))
  return <div className="screen daily">
    <div className="bar"><Link to="/livre" className="ghost">Livre</Link><Link to="/reglages" className="ghost">Réglages</Link></div>
    <h1>{title}</h1>
    <nav className="pair"><Link className="button" to="/menus">Menus</Link><Link className="button plain" to="/courses">Courses · {count ?? 0}</Link></nav>
    <details className="card">
      <summary>Personnaliser mon accueil</summary>
      <label className="tick"><input type="checkbox" checked={start} onChange={()=>{localStorage.setItem('recettes.start',start?'book':'today');setStart(!start)}}/>Ouvrir cette page au démarrage</label>
      {[...blocks,...widgets.filter(w=>!blocks.includes(w))].map((w,i)=><div key={w} className="bar">
        <label className="tick"><input type="checkbox" checked={blocks.includes(w)} onChange={()=>save(blocks.includes(w)?blocks.filter(b=>b!==w):[...blocks,w])}/>{w}</label>
        {i>0 && blocks.includes(w) && <button className="ghost" aria-label={'Monter '+w} onClick={()=>{const next=[...blocks]; next.splice(i,1); next.splice(i-1,0,w); save(next)}}>↑</button>}
      </div>)}
    </details>
    {blocks.map(w=>{
      const list = (w===widgets[2]?recipes.filter(r=>r.favorite):recent).slice(0,4)
      return <section className="card" key={w}><h2>{w}</h2>
        {w===widgets[0]?['T12:00','T19:00'].map((time,i)=>{
          const meal=meals[today+time], r=recipes.find(x=>x.id===meal?.id)
          return <Link className="daily-row" key={time} to={r?'/r/'+r.id:'/menus'}>
            {r && <Plate recipe={r}/>}<span>{i?'Soir':'Midi'} · {r?meal.servings+' pers.':'Libre'}<br/><strong>{r?.title ?? 'Choisir un repas'}</strong>{meal?.leftover && ' · Restes'}</span>
          </Link>
        }):w===widgets[1]?<Link to="/menus">{soon.map(s=>s.name+(s.expiry<today?' (date dépassée)':'')).join(', ') || 'Voir le garde-manger'}</Link>
        :w===widgets[4]?<Link to="/courses">{count ?? 0} articles à acheter →</Link>
        :list.length?list.map(r=><Link className="daily-row" key={r.id} to={'/r/'+r.id}><Plate recipe={r}/>{r.title}</Link>):<Link to="/livre">Parcourir le livre</Link>}
      </section>
    })}
  </div>
}
