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
    <header className="daily-brand">
      <img src={import.meta.env.BASE_URL+'icons/icon-192.png'} width="72" height="72" alt="" />
      <div><h1>Recettes</h1><p>{title}</p></div>
      <Link to="/reglages" aria-label="Réglages" title="Réglages"><SymbolIcon name="settings"/></Link>
    </header>
    <nav className="daily-nav" aria-label="Raccourcis">
      <Link to="/livre"><SymbolIcon name="book"/>Livre</Link>
      <Link to="/menus"><SymbolIcon name="calendar"/>Menus</Link>
      <Link to="/courses"><SymbolIcon name="basket"/>Courses{!!count && <span>{count}</span>}</Link>
    </nav>
    {blocks.map(w=>{
      const list = (w===widgets[2]?recipes.filter(r=>r.favorite):recent).slice(0,4)
      return <section className="card" key={w}><h2>{w}</h2>
        {w===widgets[0]?['T12:00','T19:00'].map((time,i)=>{
          const meal=meals[today+time], r=recipes.find(x=>x.id===meal?.id)
          return <Link className="daily-row" key={time} to={r?'/r/'+r.id:'/menus'}>
            {r ? <Plate recipe={r}/> : <span className="daily-slot"><SymbolIcon name={i?'moon':'sun'}/></span>}<span>{i?'Soir':'Midi'} · {r?meal.servings+' pers.':'Libre'}<br/><strong>{r?.title ?? 'Choisir un repas'}</strong>{meal?.leftover && ' · Restes'}</span><span className="daily-arrow" aria-hidden="true">›</span>
          </Link>
        }):w===widgets[1]?<Link to="/menus">{soon.map(s=>s.name+(s.expiry<today?' (date dépassée)':'')).join(', ') || 'Voir le garde-manger'}</Link>
        :w===widgets[4]?<Link to="/courses">{count ?? 0} article{count===1?'':'s'} à acheter →</Link>
        :list.length?list.map(r=><Link className="daily-row" key={r.id} to={'/r/'+r.id}><Plate recipe={r}/>{r.title}</Link>):<Link to="/livre">Parcourir le livre</Link>}
      </section>
    })}
    <details className="card">
      <summary>Personnaliser mon accueil</summary>
      <label className="tick"><input type="checkbox" checked={start} onChange={()=>{localStorage.setItem('recettes.start',start?'book':'today');setStart(!start)}}/>Ouvrir cette page au démarrage</label>
      {[...blocks,...widgets.filter(w=>!blocks.includes(w))].map((w,i)=><div key={w} className="bar">
        <label className="tick"><input type="checkbox" checked={blocks.includes(w)} onChange={()=>save(blocks.includes(w)?blocks.filter(b=>b!==w):[...blocks,w])}/>{w}</label>
        {i>0 && blocks.includes(w) && <button className="ghost" aria-label={'Monter '+w} onClick={()=>{const next=[...blocks]; next.splice(i,1); next.splice(i-1,0,w); save(next)}}>↑</button>}
      </div>)}
    </details>
  </div>
}

const icons = {
  settings: <><circle cx="12" cy="12" r="3"/><path d="M10 2h4l.6 2.5 2 .9 2.3-1.3 2.9 3-1.4 2.2.9 2 2 .7v3l-2.6.6-1 1.8.8 2-3.1 2.3-2.1-1.5-2 .4L12 23l-3.5-.8-.2-2.6-2-1.4-2.3.6-2-3.4 1.7-1.9v-2.3L2 9.5 3.8 6l2.5.5 2-1.5Z"/></>,
  book: <path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15"/>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/></>,
  basket: <path d="M2 9h20l-3 11H5ZM6 9l4-6m8 6-4-6M10 13v3m4-3v3"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon: <path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>,
}
function SymbolIcon({name}:{name:keyof typeof icons}) {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}
