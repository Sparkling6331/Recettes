/** Une prononciation vide signale un mot à corriger. */
export interface Pronunciation { term: string; reading: string }
export const voicePrefix = 'voix/'
const clean = (s:string) => s.normalize('NFC').replace(/’/g,"'").replace(/\s+/g,' ')
export const voiceId = (term:string) => voicePrefix + clean(term.trim()).toLowerCase()

export function validPronunciation(p:Pronunciation) {
  return typeof p?.term === 'string' && typeof p.reading === 'string' &&
    p.term.length <= 80 && /^[\p{L}\d](?:[^<>]*[\p{L}\d])?$/u.test(p.term) &&
    /\p{L}/u.test(p.term) && p.reading.length <= 120 &&
    (!p.reading || (/[\p{L}\d]/u.test(p.reading) && !/[<>]/.test(p.reading)))
}

// Après conversion des quantités. Une seule passe, sans réinterpréter les remplacements.
export function pronounce(text:string, entries:Pronunciation[]) {
  const rules = new Map(entries.filter(p=>p.reading && validPronunciation(p)).map(p=>[voiceId(p.term),p.reading]))
  if (!rules.size) return text
  const terms = [...rules.keys()].map(k=>k.slice(voicePrefix.length)).sort((a,b)=>b.length-a.length)
    .map(t=>t.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&').replace(/'/g,"['’]").replace(/ /g,'\\s+'))
  const pattern = new RegExp('(?<![\\p{L}\\p{M}\\d])(?:'+terms.join('|')+')(?![\\p{L}\\p{M}\\d])','giu')
  return text.normalize('NFC').replace(pattern,match=>rules.get(voiceId(match)) ?? match)
}
