import { useState } from 'react'
import { webRecipe } from '../webRecipe.ts'
import type { Recipe } from '../types.ts'

export default function WebImport({accept}:{accept:(r:Recipe)=>void}){
  const [url,setUrl]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function load(file?:File){
    setBusy(true)
    setError('')
    try {
      const source=url.trim()
      if(!file || source){
        if(!/^https:\/\//i.test(source)) throw new Error('Indique une adresse HTTPS.')
        const parsed=new URL(source)
        if(parsed.username || parsed.password)throw new Error('Adresse non prise en charge.')
      }
      const limit=5000000
      let html:string
      if(file){
        if(file.size>limit)throw new Error('Fichier trop volumineux (5 Mo maximum).')
        html=await file.text()
      } else {
        const response=await fetch(source,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
        if(!response.ok || !response.body)throw new TypeError()
        const reader=response.body.getReader(), decoder=new TextDecoder()
        let bytes=0
        html=''
        for(;;){
          const chunk=await reader.read()
          if(chunk.done)break
          bytes+=chunk.value.length
          if(bytes>limit){await reader.cancel();throw new Error('Page trop volumineuse (5 Mo maximum).')}
          html+=decoder.decode(chunk.value,{stream:true})
        }
        html+=decoder.decode()
      }
      accept(webRecipe(html,source))
    }catch(e){setError(e instanceof Error && e.name==='Error'?e.message:'Lecture impossible. Vérifie le lien ou charge la page enregistrée en HTML. Certains sites bloquent la lecture directe.')}
    finally{setBusy(false)}
  }
  return <details className="card">
    <summary>Importer depuis une adresse web</summary>
    <p>Pour les sites publiant des recettes au format JSON-LD. Vérifie les portions et les quantités. Le texte des étapes reste celui du site.</p>
    <label>Adresse de la recette<input type="url" placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)}/></label>
    <button className="button" disabled={busy || !url.trim()} onClick={()=>load()}>{busy?'Lecture…':'Lire la recette'}</button>
    <label className="button plain file-button">Charger une page HTML
      <input type="file" accept=".html,.htm,text/html" disabled={busy} onChange={e=>{const file=e.target.files?.[0]; if(file)void load(file);e.target.value=''}}/>
    </label>
    {error && <p className="bad" role="alert">{error}</p>}
  </details>
}
