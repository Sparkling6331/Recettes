import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../db.ts'
import { toast } from '../messages.ts'
import { pronounce, validPronunciation, voiceId, voicePrefix, type Pronunciation } from '../pronunciation.ts'
import type { Segment } from '../quantities.ts'
import { spokenStep } from '../spokenStep.ts'
import { getLink } from '../sync/invitation.ts'

export default function Voice({segments}:{segments:Segment[]}) {
  const [playing,set] = useState(false)
  const [editing,edit] = useState(false)
  const current = useRef<SpeechSynthesisUtterance | null>(null)
  const entries = useLiveQuery(async()=>{
    const rows = await db.family.where('id').startsWith(voicePrefix).toArray()
    return rows.flatMap(r=>'voice' in r ? [r.voice] : [])
  })
  useEffect(()=>()=>{ current.current=null; window.speechSynthesis?.cancel() },[])
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance || !entries) return null
  const text = spokenStep(segments)
  function stop() {
    current.current=null
    speechSynthesis.cancel()
    set(false)
  }
  function speak(message:string) {
    stop()
    const voice = new SpeechSynthesisUtterance(message)
    current.current=voice
    voice.lang='fr-FR'
    voice.rate=0.93
    voice.onend=()=>{ if(current.current===voice) set(false) }
    voice.onerror=e=>{
      if(current.current!==voice) return
      set(false)
      if(!['interrupted','canceled'].includes(e.error)) toast('Lecture vocale indisponible')
    }
    set(true)
    speechSynthesis.speak(voice)
  }
  return <div className="voice-actions">
    <button className="ghost" onClick={()=>playing ? stop() : speak(pronounce(text,entries))}>{playing?'Arrêter la lecture':'Écouter l’étape'}</button>
    <button className="voice-edit" onClick={()=>{stop();edit(true)}}>Corriger la voix</button>
    {editing && <Dictionary entries={entries} text={text} speak={speak} close={()=>{stop();edit(false)}} />}
  </div>
}

function Dictionary({entries,text,speak,close}:{entries:Pronunciation[]; text:string; speak:(s:string)=>void; close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [term,setTerm] = useState('')
  const [reading,setReading] = useState('')
  const [removing,remove] = useState(false)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  useEffect(()=>{ dialog.current?.showModal() },[])
  const shared = !!getLink()
  const id = voiceId(term)
  const entry = entries.find(p=>voiceId(p.term)===id)
  const voice = {term:term.trim(),reading:reading.trim()}
  const valid = validPronunciation(voice)
  const words = [...new Set(text.match(/\p{L}+(?:-\p{L}+)*/gu)?.filter(w=>w.length>1 || !/^[dljsmctn]$/i.test(w)))]
  function select(value:string) {
    setTerm(value)
    setReading(entries.find(p=>voiceId(p.term)===voiceId(value))?.reading ?? '')
    remove(false)
    setError('')
  }
  async function save(deleting=false) {
    if(busy || (!deleting && (!valid || (!voice.reading && entry)))) return
    setBusy(true)
    try {
      await db.transaction('rw',db.family,async()=>{
        const row = await db.family.get(id)
        if ((row && 'voice' in row ? row.voice.reading : undefined)!==entry?.reading)
          throw new Error('conflict')
        if(deleting) await db.family.delete(id)
        else await db.family.put({id,voice})
      })
      close()
      toast(deleting?'Entrée supprimée':voice.reading?'Prononciation enregistrée':'Mot signalé')
    } catch {
      setBusy(false)
      setError('Enregistrement impossible. Rouvre le dictionnaire et réessaie.')
    }
  }
  return <dialog className="dialog voice-dialog" ref={dialog} aria-labelledby="dict-title" onCancel={close}
    onClick={e=>{if(e.target===dialog.current) close()}}>
    <form onSubmit={e=>{e.preventDefault();void save()}}>
      <div className="voice-actions"><h2 id="dict-title">Prononciation</h2>
        <button type="button" className="ghost" onClick={close}>Fermer</button></div>
      <p>{shared?'Partagé avec la famille à la prochaine synchronisation. Mets tous les appareils à jour avant le premier partage.':'Sur cet appareil. Pour partager, rejoins la base familiale dans Réglages.'}</p>
      <p>Touche un mot de la phrase lue ou saisis une expression.</p>
      <div className="voice-words">{words.map(w=><button type="button" key={w} aria-pressed={voiceId(w)===id} onClick={()=>select(w)}>{w}</button>)}</div>
      <label className="field">Mot ou expression<input maxLength={80} value={term} onChange={e=>select(e.target.value)}/></label>
      <label className="field">À prononcer<input maxLength={120} value={reading} placeholder="Ex. o-gnon" onChange={e=>{setReading(e.target.value);remove(false)}}/>
        {!entry && <small>Laisse vide pour signaler le mot à corriger.</small>}</label>
      {term.trim() && !valid && <small>Vérifie le texte et retire la ponctuation au début et à la fin de l’expression.</small>}
      {voice.reading && <button className="ghost" type="button" disabled={!valid} onClick={()=>speak(voice.reading)}>Tester la prononciation</button>}
      <button className="button" disabled={busy || !valid || (!!entry && !voice.reading)}>{voice.reading?'Enregistrer la correction':'Signaler ce mot'}</button>
      {entry && <button className={removing?'button danger':'button plain'} disabled={busy} type="button" onClick={()=>removing?void save(true):remove(true)}>
        {removing?'Confirmer la suppression':'Supprimer cette entrée'}</button>}
      {error && <p role="alert">{error}</p>}
      {!!entries.length && <><h3>Dictionnaire ({entries.length})</h3>
        {entries.map(p=><button key={voiceId(p.term)} className="ghost" type="button" onClick={()=>{
          select(p.term)
          dialog.current?.querySelector('input')?.scrollIntoView({block:'center'})
        }}>{p.term} → {p.reading || 'À corriger'}</button>)}</>}
    </form>
  </dialog>
}
