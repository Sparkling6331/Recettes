import type { Segment } from './quantities.ts'
import { normalize } from './text.ts'

// Le genre dépend du premier nom de la quantité, par exemple « une tranche de pain ».
const feminine = new Set(`
  cuillère cuiller pincée tranche feuille botte gousse branche poignée tasse
  louche boîte bouteille barquette noix noisette boule portion dose goutte
  livre plaquette tablette rondelle lamelle tête tige pointe rasade couche
  pièce unité baguette pâte galette crêpe petite grande grosse belle
  bonne fine épaisse demi moyenne entière minute seconde heure nuit
  fois poêle casserole plaque assiette spatule fourchette aubergine courgette tomate
  carotte échalote patate pomme poire banane fraise framboise pêche orange
  mandarine clémentine mangue prune cerise figue datte amande olive endive
  betterave laitue salade courge citrouille asperge côte saucisse escalope crevette
  sardine truite dorade mozzarella crème brioche vanille épice verrine râpure
  lèchefrite terrine cocotte carafe marmite passoire planche cuve part moitié
  cuisse aile poitrine paupiette écrasée quenelle conserve brique miche fève
  lentille graine baie myrtille mûre pastèque nectarine grenade racine gaufre
  tarte quiche pizza tortilla brochette papillote coquille cuillerée cuillerées
`.trim().split(/\s+/).map(normalize))

const units: Record<string, string> = {
  g:'gramme', gr:'gramme', kg:'kilogramme', mg:'milligramme',
  l:'litre', ml:'millilitre', cl:'centilitre', dl:'décilitre',
  cm:'centimètre', mm:'millimètre', min:'minute', mn:'minute', h:'heure', s:'seconde', sec:'seconde',
  '°':'degré', '°c':'degré Celsius', '°f':'degré Fahrenheit',
}
const fractions: Record<string, string> = {
  '1/2':'½', '1/3':'⅓', '2/3':'⅔', '1/4':'¼', '3/4':'¾',
  '0,5':'½', '0,25':'¼', '0,75':'¾',
}
const parts: Record<string,string> = { '¼':'un quart', '⅓':'un tiers', '⅔':'deux tiers', '¾':'trois quarts' }

function count(value: string, female: boolean) {
  const one = female ? 'une' : 'un'
  if (value === '1') return one
  const tens: Record<string,string> = {21:'vingt',31:'trente',41:'quarante',51:'cinquante',61:'soixante'}
  if (tens[value]) return tens[value]+' et '+one
  if (value === '81') return 'quatre-vingt-'+one
  return value
}

function spokenAmount(raw: string, noun: string) {
  const number = raw.replace(/\s*\/\s*/g,'/').replace('.',',').replace(/^une?$/i,'1')
  const mixed = number.match(/^(\d+)\s*([¼½¾⅓⅔]|1\/2|1\/3|2\/3|1\/4|3\/4)$/)
  const decimal = number.match(/^(\d+),(5|25|75)0*$/)
  const whole = mixed?.[1] ?? decimal?.[1]
  const part = mixed?.[2] ?? (decimal ? '0,'+decimal[2] : number)
  const fraction = fractions[part] ?? part
  const singleFraction = !Number(whole) && (fraction === '½' || !!parts[fraction])
  const plural = !singleFraction && Number(whole ?? number.replace(',','.')) >= 2
  const key = normalize(noun).replace(/[.\s]/g,'')
  const spoon = /^(?:c|cuil|cuill|cuilleres?)a?(s|soupe|c|cafe)$/.exec(key)
  if (/^une?$/i.test(raw) && !spoon) return raw+' '+noun
  const expanded = spoon
    ? 'cuillère à '+(spoon[1].startsWith('s') ? 'soupe' : 'café')
    : Object.hasOwn(units,key) ? units[key] : undefined
  const word = expanded && plural ? expanded.replace(/^\S+/, '$&s') : expanded ?? noun
  const first = normalize(word.split(' ')[0])
  const head = feminine.has(first) ? first : first.replace(/s$/,'')
  const female = feminine.has(head)
  const half = female ? 'demie' : 'demi'
  if (singleFraction) {
    if (fraction === '½') return count('1',female)+' demi-'+word
    if (head === 'd' || head === 'de') return parts[fraction]+' '+word
    const elide = /^[aeiou]/.test(head) || /^(heure|huile)/.test(head)
    return parts[fraction]+(elide?' d’':' de ')+word
  }
  if (whole) return count(whole,female)+' '+word+' et '+(fraction === '½' ? half : parts[fraction])
  return count(number,female)+' '+word
}

// Les étapes importées peuvent contenir des mesures directement dans le texte.
const fraction = String.raw`(?:1\s*\/\s*[234]|2\s*\/\s*3|3\s*\/\s*4)`
const amount = String.raw`(?:\d+\s+)?${fraction}|(?:\d+\s*)?[¼½¾⅓⅔]|\d+(?:[.,]\d+)?|une?(?=\s+c)`
const spoonUnit = String.raw`c(?:uill?(?:ères?)?)?\.?\s*(?:[àa]\s*)?(?:soupe|caf[ée]|[sc])(?!\p{L})\.?`
const measure = new RegExp(String.raw`(?<![\p{L}\d/.,])(${amount})\s*(${spoonUnit}|°(?:\s*[CF])?|\p{L}+)(?!\p{L})`, 'giu')

export function spokenStep(segments: Segment[]): string {
  return segments.map(s => typeof s === 'string' ? s : s.qty).join('')
    .replace(/\b(\d+)\s*h\s*([0-5]?\d)(?!\d|\s*min)/gi, (_,h,m) => h+' h'+(Number(m) ? ' '+Number(m)+' min' : ''))
    .replace(measure, (original, value: string, noun: string) => {
      if (noun === 'à') return original
      return spokenAmount(value,noun)
    })
}
