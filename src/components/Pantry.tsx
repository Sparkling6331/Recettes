import { useState } from 'react'
import { db } from '../db.ts'
import type { Stock } from '../family.ts'
import { dayKey } from '../planner.ts'
import { toast } from '../messages.ts'

const blank = {id:'',name:'',qty:null,unit:'',place:'Placard',expiry:''}
export default function Pantry({stock}:{stock:Stock[]}) {
  const [item,set] = useState<Stock>(blank)
  const date = new Date(), today = dayKey(date)
  date.setDate(date.getDate()+3)
  const soon = dayKey(date)
  const urgent = stock.filter(s=>s.expiry && s.expiry<=soon)
  return <details className="card">
    <summary>Garde-manger · {stock.length}{urgent.length ? ' · '+urgent.length+' à vérifier':''}</summary>
    <p>Les produits dont la date est passée sont exclus des calculs. Sans quantité, le produit est considéré disponible à volonté.</p>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault()
      if (!item.name.trim()) return
      const id = item.id || crypto.randomUUID()
      await db.family.put({id,stock:{...item,id,name:item.name.trim()}})
      set(blank)
      toast('Réserves mises à jour')
    }}>
      <label>Produit<input required value={item.name} placeholder="Farine" onChange={e=>set({...item,name:e.target.value})}/></label>
      <div className="pair">
        <label>Quantité<input type="number" step="any" min="0.001" value={item.qty ?? ''} onChange={e=>set({...item,qty:e.target.value ? +e.target.value:null})}/></label>
        <label>Unité<select value={item.unit} onChange={e=>set({...item,unit:e.target.value})}>
          <option value="">Pièces</option>{['g','kg','ml','cl','l'].map(u=><option key={u}>{u}</option>)}
        </select></label>
      </div>
      <label>Rangement<select value={item.place} onChange={e=>set({...item,place:e.target.value})}>
        {['Placard','Réfrigérateur','Congélateur'].map(p=><option key={p}>{p}</option>)}
      </select></label>
      <label>Date limite<input type="date" value={item.expiry} onChange={e=>set({...item,expiry:e.target.value})}/></label>
      <button className="button">{item.id?'Mettre à jour':'Ajouter aux réserves'}</button>
      {item.id && <button type="button" className="link" onClick={()=>set(blank)}>Annuler</button>}
    </form>
    {stock.map(s=><div key={s.id}>
      <strong>{s.name} · {s.qty ?? 'à volonté'} {s.unit}</strong> · {s.place}
      {s.expiry && <p className={s.expiry<=soon?'bad':''}>{s.expiry<today?'Date dépassée':s.expiry<=soon?'À vérifier rapidement':'Date limite'} · {s.expiry.split('-').reverse().join('/')}</p>}
      <div className="bar"><button className="ghost" onClick={()=>set(s)}>Modifier</button>
      <button className="ghost" onClick={()=>{void db.family.delete(s.id); if(item.id===s.id)set(blank)}}>Retirer</button></div>
    </div>)}
  </details>
}
