import { normalize } from './text.ts'
import { portions } from './quantities.ts'
import type { Recipe } from './types.ts'

export interface Meal { id: string; servings: number; leftover?: boolean }
export type Week = Record<string, Meal>
export const dayKey = (date: Date) => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
export function weekOf(date: Date, offset: number) {
  return Array.from({length:7}, (_,i) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay()+6)%7 + offset*7 + i, 12))
}

export function shoppingFor(week: Week, recipes: Recipe[], pantry: string[]) {
  const available = new Set(pantry.map(normalize))
  return Object.values(week).flatMap(meal => {
    if (meal.leftover) return []
    const r = recipes.find(x => x.id === meal.id)
    if (!r) return []
    return r.ingredients.filter(i => ![i.name, i.plural].some(n => n && available.has(normalize(n)))).map(i => {
      const shares = r.steps.flatMap(s => s.uses).filter(u => u.ing === i.id).map(u => u.share)
      return { name:i.name, plural:i.plural, unit:i.unit, qty:portions(i, shares, meal.servings, r.servings).total, source:r.title }
    })
  })
}

export function reminder(slot: string, title: string, hours: number) {
  const start = new Date(slot)
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  const name = title.replace(/\\/g,'\\\\').replace(/[\r\n]+/g,' ').replace(/[,;]/g,'\\$&')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Recettes//Menus//FR','BEGIN:VEVENT',
    'UID:'+slot.replace(/[-:]/g,'')+'@recettes.local','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(start),
    'DTEND:'+stamp(new Date(+start+3600000)), 'SUMMARY:'+name,'BEGIN:VALARM','ACTION:DISPLAY',
    'DESCRIPTION:Préparer ou décongeler '+name,'TRIGGER:-PT'+hours+'H','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
