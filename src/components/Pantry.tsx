import { useUnsaved } from '../update.ts'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../db.ts'
import type { Stock } from '../family.ts'
import { useLibrary } from '../library.ts'
import { toast } from '../messages.ts'
import { common, completeName, places, productLine, readTicket, splitProducts, suggestNames, units } from '../pantry.ts'
import { dayKey } from '../planner.ts'
import { readShopping, singularKey } from '../shopping.ts'

type Product = Omit<Stock, 'id'>
const summary = (s: Product) => [s.qty ?? 'à volonté', s.unit].filter(Boolean).join(' ')

function Fields({ item, change }: { item: Product; change: (item: Product) => void }) {
  return <div className="stack">
    <label>Nom du produit<input required value={item.name} onChange={e=>change({...item,name:e.target.value})}/></label>
    <div className="pair">
      <label>Quantité<input type="number" step="any" min="0.001" value={item.qty ?? ''} onChange={e=>change({...item,qty:e.target.value ? +e.target.value:null})}/></label>
      <label>Unité<select value={item.unit} onChange={e=>change({...item,unit:e.target.value})}>
        {[...new Set([...units,item.unit])].map(u=><option key={u} value={u}>{u || 'Pièces'}</option>)}
      </select></label>
    </div>
    <label>Rangement<select value={item.place} onChange={e=>change({...item,place:e.target.value})}>
      {places.map(p=><option key={p}>{p}</option>)}
    </select></label>
    <label>Date limite<input type="date" value={item.expiry} onChange={e=>change({...item,expiry:e.target.value})}/></label>
  </div>
}

export default function Pantry({stock}:{stock:Stock[]}) {
  const { recipes } = useLibrary()
  const purchases = useLiveQuery(() => readShopping()) ?? []
  const [lines, setLines] = useState('')
  const [review, setReview] = useState<Product[]>([])
  const [edit, setEdit] = useState<Stock | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  useUnsaved(!!lines.trim() || !!edit || !!status)
  const scan = useRef<AbortController | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => () => scan.current?.abort(), [])
  const date = new Date(), today = dayKey(date)
  date.setDate(date.getDate()+3)
  const soon = dayKey(date)
  const urgent = stock.filter(s=>s.expiry && s.expiry<=soon)
  const checked = purchases.filter(i => i.checked && !i.alexa)
  const names = [...purchases.map(i=>i.name), ...stock.map(i=>i.name), ...common, ...recipes.flatMap(r=>r.ingredients.map(i=>i.name))]
  const last = splitProducts(lines).at(-1) ?? ''
  const suggestions = suggestNames(names,last)
  const valid = review.length > 0 && review.every(p=>p.name.trim() && (p.qty === null || (Number.isFinite(p.qty) && p.qty > 0)))

  function draft(text:string) {
    // Conserver les corrections des lignes qui n'ont pas changé.
    const old = splitProducts(lines)
    let index = 0
    const previous = old.map(line => productLine(line,stock) ? review[index++] : null)
    const next = splitProducts(text).flatMap((line,i) => {
      const row = line===old[i] && previous[i] ? previous[i] : productLine(line,stock)
      return row ? [row] : []
    })
    setLines(text)
    setReview(next)
    setError('')
  }

  async function photo(file?:File) {
    if (!file || scan.current) return
    if (file.type && !file.type.startsWith("image/")) { setError("Choisis un fichier image."); return }
    const controller = new AbortController()
    scan.current = controller
    const timeout = setTimeout(()=>controller.abort(),60000)
    setStatus('Ouverture de la photo…')
    setError('')
    try {
      const {scanPantry} = await import('../scanPantry.ts')
      if (controller.signal.aborted) throw new Error()
      const text = await scanPantry(file,controller.signal,setStatus)
      const found = readTicket(text)
      if (!found.length) setError('Aucun produit lisible. Essaie une photo plus proche et bien éclairée.')
      else {
        draft([lines.trimEnd(),...found].filter(Boolean).join('\n'))
        field.current?.scrollIntoView({block:'center'})
      }
    } catch {
      if (scan.current === controller) setError('Lecture impossible. Réessaie avec un cadrage plus serré ou saisis les produits.')
    } finally {
      clearTimeout(timeout)
      if (scan.current === controller) {
        scan.current=null
        setStatus('')
      }
    }
  }

  async function save() {
    if (!valid || busy || scan.current) return
    setBusy(true)
    try {
      const rows = review.map(p=>{
        const id=crypto.randomUUID()
        return {id,stock:{...p,id,name:p.name.trim()}}
      })
      await db.transaction('rw',db.family,()=>db.family.bulkAdd(rows))
      setReview([])
      setLines('')
      setError('')
      toast(rows.length===1?'Produit ajouté':rows.length+' produits ajoutés')
    } catch { setError('Ajout impossible. Ta liste est conservée à l’écran.') }
    finally { setBusy(false) }
  }

  function remove(index:number) {
    let n=0
    setLines(splitProducts(lines).filter(line=>!productLine(line,stock) || n++!==index).join('\n'))
    setReview(review.filter((_,i)=>i!==index))
  }

  return <details className="card pantry">
    <summary>Garde-manger · {stock.length}{urgent.length ? ' · '+urgent.length+' à vérifier':''}</summary>
    <div className="pair">
      <label className="button file-button">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/></svg>
        Photo
        <input aria-label="Prendre une photo" type="file" capture="environment" accept="image/*" disabled={!!status || busy} onChange={e=>{void photo(e.target.files?.[0]);e.target.value=''}}/>
      </label>
      <label className="button plain file-button">Galerie
        <input aria-label="Choisir une photo" type="file" accept="image/*" disabled={!!status || busy} onChange={e=>{void photo(e.target.files?.[0]);e.target.value=''}}/>
      </label>
    </div>
    {checked.length>0 && <button className="button plain" disabled={!!status || busy} onClick={()=>{
      const list = checked.map(i=>[i.qty,i.unit,i.name].filter(Boolean).join(' '))
      draft([...new Set([...splitProducts(lines),...list].map(l=>l.trim()).filter(Boolean))].join('\n'))
    }}>Reprendre les courses cochées ({checked.length})</button>}
    <p className="soft">Cadre le texte d’un ticket, d’une liste ou d’une étiquette. La photo reste sur cet appareil.</p>
    {status && <div className="bar"><span role="status">{status}</span>
      <button className="ghost" onClick={()=>{scan.current?.abort();scan.current=null;setStatus('')}}>Annuler</button></div>}
    {error && <p role="alert" className="bad">{error}</p>}
    <fieldset className="stack" disabled={!!status || busy}>
      <label>Produit
        <textarea rows={3} ref={field} placeholder={'6 œufs\n500 g de farine\nLait 1 L'} value={lines} onChange={e=>draft(e.target.value)}/>
      </label>
      <small>Sépare les produits par une virgule ou un retour à la ligne. Sans quantité, ils comptent à volonté.</small>
      {!!suggestions.length && <div className="pantry-picks">
        {suggestions.map(name=><button type="button" className="ghost" key={name} onClick={()=>{
          draft([...splitProducts(lines).slice(0,-1),completeName(last,name),''].join('\n'))
          field.current?.focus()
        }}>{name}</button>)}
      </div>}
      {review.length>0 && <>
        <div className="bar"><h3>À vérifier · {review.length}</h3>
          <button className="link" onClick={()=>draft('')}>Effacer</button></div>
        <small>Touche une ligne pour corriger, choisir le rangement ou dater le produit.</small>
        {review.map((item,i)=><div className="pantry-line" key={i}>
          <details>
            <summary>{item.name || 'À compléter'} · {summary(item)}
              <small>{item.place}{item.expiry && ' · '+item.expiry.split('-').reverse().join('/')}</small>
              {stock.some(s=>singularKey(s.name)===singularKey(item.name)) && <small>Déjà en stock · nouveau lot</small>}
            </summary>
            <Fields item={item} change={p=>setReview(review.map((old,j)=>j===i?p:old))}/>
          </details>
          <button className="ghost" aria-label={'Écarter '+item.name} onClick={()=>remove(i)}>×</button>
        </div>)}
      </>}
      <button className="button" disabled={!valid} onClick={save}>Ajouter aux réserves</button>
    </fieldset>
    {!!stock.length && <h3>En réserve</h3>}
    {stock.map(s=><div key={s.id}>
      <strong>{s.name} · {summary(s)}</strong> · {s.place}
      {s.expiry && <p className={s.expiry<=soon?'bad':''}>{s.expiry<today?'Date dépassée':s.expiry<=soon?'À vérifier rapidement':'Date limite'} · {s.expiry.split('-').reverse().join('/')}</p>}
      {edit?.id===s.id ? <form className="stack" onSubmit={async e=>{
        e.preventDefault()
        if (!edit.name.trim()) return
        await db.family.put({id:s.id,stock:{...edit,name:edit.name.trim()}})
        setEdit(null)
        toast('Réserves mises à jour')
      }}>
        <Fields item={edit} change={p=>setEdit({...p,id:s.id})}/>
        <button className="button">Mettre à jour</button>
        <button type="button" className="link" onClick={()=>setEdit(null)}>Annuler</button>
      </form>:<div className="bar"><button className="ghost" onClick={()=>setEdit(s)}>Modifier</button>
      <button className="ghost" onClick={()=>db.family.delete(s.id)}>Retirer</button></div>}
    </div>)}
  </details>
}
