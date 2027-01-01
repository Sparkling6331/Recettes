import { asUnit } from './importFormat.ts'
import { guessAisle, parseManualItem, singularKey } from './shopping.ts'
import { normalize } from './text.ts'
import type { Stock } from './family.ts'

export const places = ['Placard', 'Réfrigérateur', 'Congélateur']
export const units = ['', 'g', 'kg', 'ml', 'cl', 'dl', 'l']
export const common = ['Œufs', 'Lait', 'Farine', 'Tomates', 'Beurre', 'Riz', 'Sucre', 'Pâtes', 'Oignons', 'Pommes', 'Yaourts', 'Carottes', 'Huile d’olive', 'Poulet', 'Crème fraîche', 'Sel', 'Poivre', 'Pommes de terre']

export function locationFor(name: string, stock: Stock[]) {
  const prior = stock.find(s => singularKey(s.name) === singularKey(name))
  if (prior) return prior.place
  if (/\b(surgele|congele|glace|sorbet)/.test(normalize(name))) return places[2]
  return ['Crémerie & œufs', 'Boucherie & poisson'].includes(guessAisle(name)) ? places[1] : places[0]
}

const quantityOnly = /^\s*\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|dl|l)?\s*$/i

export function splitProducts(text: string) {
  return text.split(/\r?\n|;|,(?!\d)/)
}

export function productLine(line: string, stock: Stock[] = []): Omit<Stock, 'id'> | null {
  const value = line.trim().replace(/^[•*–-]\s*/, '')
  if (quantityOnly.test(value)) return null
  const suffix = value.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|cl|dl|l|litres?|grammes?|kilos?|pièces?)$/iu)
  const parsed = suffix
    ? { name: suffix[1], qty: Number(suffix[2].replace(',', '.')), unit: asUnit(suffix[3]) }
    : parseManualItem(value)
  if (!parsed || !/\p{L}/u.test(parsed.name)) return null
  const name = parsed.name.trim()
  return { name, qty: parsed.qty, unit: parsed.unit, place: locationFor(name, stock), expiry: '' }
}

export function readTicket(text: string) {
  return text.split(/\r?\n/).flatMap(raw => {
    const line = raw.trim().replace(/\s+\d+[.,]\d{2}\s*(?:€|eur|[a-z])?$/i, '').trim()
    if (!/\p{L}{2}/u.test(line) || /^(?:total|sous.total|tva|cb|caisse|ticket|carte|merci|montant|rendu|tel|date|paiement|especes|remise|prix|solde|monnaie|siret|www)\b/.test(normalize(line)) || /@|https?:|\d{7,}/i.test(line)) return []
    return [line.toLocaleUpperCase('fr') === line ? line.toLocaleLowerCase('fr') : line]
  })
}

export function suggestNames(names: string[], line: string) {
  const parsed = parseManualItem(line)
  const query = quantityOnly.test(line) ? '' : normalize(parsed?.name ?? '')
  const seen = new Set<string>()
  return names.filter(name => {
    const key = singularKey(name)
    if (!key || seen.has(key) || !normalize(name).includes(query)) return false
    seen.add(key)
    return true
  }).sort((a,b) => Number(normalize(b).startsWith(query)) - Number(normalize(a).startsWith(query))).slice(0,6)
}

export function completeName(line: string, name: string) {
  const parsed = parseManualItem(line)
  const prefix = quantityOnly.test(line) ? line.trim()
    : parsed?.qty != null ? [parsed.qty, parsed.unit].filter(Boolean).join(' ') : ''
  return [prefix,name].filter(Boolean).join(' ')
}
