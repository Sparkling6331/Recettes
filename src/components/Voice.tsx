import { spokenStep } from '../spokenStep.ts'
import { useEffect, useState } from 'react'
import { toast } from '../messages.ts'
import type { Segment } from '../quantities.ts'

export default function Voice({segments}:{segments:Segment[]}) {
  const [playing,set] = useState(false)
  const text = spokenStep(segments)
  useEffect(()=>()=>window.speechSynthesis?.cancel(),[])
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return null
  return <button className="ghost" onClick={()=>{
    if (playing) { speechSynthesis.cancel();set(false);return }
    const voice = new SpeechSynthesisUtterance(text)
    voice.lang='fr-FR'
    voice.rate=0.93
    voice.onend=()=>set(false)
    voice.onerror=e=>{set(false);if(!['interrupted','canceled'].includes(e.error))toast('Lecture vocale indisponible')}
    set(true)
    speechSynthesis.speak(voice)
  }}>{playing?'Arrêter la lecture':'Écouter l’étape'}</button>
}
