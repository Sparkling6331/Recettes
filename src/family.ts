import type { Pronunciation } from './pronunciation.ts'
import type { Recipe } from './types.ts'
import { dayKey, shoppingFor, type Week, type Meal } from './planner.ts'
import { mergeShoppingItems, normalizeUnit, singularKey, type ShoppingItem } from './shopping.ts'
import { activeMinutes } from './search.ts'

export interface Stock {
  id: string
  name: string
  place: string
  qty: number | null
  unit: string
  expiry: string
}
export type FamilyRow = {id:string; updatedAt?:number} & ({meal:Meal} | {stock:Stock} | {voice:Pronunciation})
export function unpack(rows:FamilyRow[]) {
  const meals: Week = {}, stock: Stock[] = []
  for (const row of rows) {
    if ('meal' in row) meals[row.id] = row.meal
    else if ('stock' in row) stock.push(row.stock)
  }
  stock.sort((a,b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'))
  return {meals,stock}
}

export function needs(week:Week, recipes:Recipe[], stock:Stock[], today:string) {
  // Un lot ne peut servir qu'une fois. On utilise les dates les plus proches en premier.
  const lots = stock.map(s=>({...s, ...normalizeUnit(s.qty,s.unit)}))
    .sort((a,b)=>(a.expiry || '9999').localeCompare(b.expiry || '9999'))
  const shopping = []
  for (const [slot,meal] of Object.entries(week).sort(([a],[b])=>a.localeCompare(b))) {
    const date = /^\d{4}-\d{2}-\d{2}/.test(slot) && slot>today ? slot.slice(0,10) : today
    for (const item of shoppingFor({slot:meal},recipes,[])){
      const amount = normalizeUnit(item.qty,item.unit)
      const names = [item.name,item.plural].map(singularKey)
      for (const lot of lots) {
        if (lot.expiry && lot.expiry<date || !names.includes(singularKey(lot.name))) continue
        if(lot.qty===null){amount.qty=0;break}
        if(amount.qty===null || lot.unit!==amount.unit) continue
        const used = Math.min(amount.qty,lot.qty)
        amount.qty = Math.round((amount.qty-used)*1000)/1000
        lot.qty -= used
      }
      if(amount.qty!==0) shopping.push({...item,qty:amount.qty,unit:amount.unit})
    }
  }
  return mergeShoppingItems([],shopping)
}

// Une ligne stable par semaine et unité. Les achats manuels et les autres semaines restent indépendants.
export function reconcile(items:ShoppingItem[], incoming:ShoppingItem[], week:string) {
  const next = items.filter(i => i.week !== week)
  for (const item of incoming) {
    const id = 'menu/'+week+'/'+item.key
    const old = items.find(i => i.id === id)
    if (old && old.qty === item.qty) next.push({...old,sources:item.sources})
    else next.push({...item,id,week,at:old?.at ?? item.at})
  }
  return next
}

export function rank(recipes:Recipe[], stock:Stock[], today:string, servings?:number) {
  return recipes.map(recipe => {
    const missing = needs({one:{id:recipe.id,servings:servings ?? recipe.servings}},[recipe],stock,today)
    const total = mergeShoppingItems([],recipe.ingredients).length
    const score = total ? Math.round((1-missing.length/total)*100) : 0
    const expiry = stock.find(s => s.expiry >= today && recipe.ingredients.some(i => singularKey(i.name) === singularKey(s.name)))?.expiry
    return {recipe,missing,score,expiry}
  }).sort((a,b) => b.score-a.score || (a.expiry || '9999').localeCompare(b.expiry || '9999'))
}

export function generate(days:Date[], existing:Week, recipes:Recipe[], stock:Stock[], persons:number, limit:number, today:string) {
  const pool = rank(recipes.filter(r => !limit || (activeMinutes(r) ?? Infinity) <= limit),stock,today,persons)
  const used = new Set(Object.values(existing).map(m => m.id))
  const result:FamilyRow[] = []
  for (const day of days) for (const time of ['T12:00','T19:00']) {
    const id = dayKey(day)+time
    if (existing[id] || dayKey(day)<today || !pool.length) continue
    if (pool.every(x => used.has(x.recipe.id))) used.clear()
    const choices = pool.filter(x => !used.has(x.recipe.id))
    const {recipe} = choices[0]
    used.add(recipe.id)
    result.push({id,meal:{id:recipe.id,servings:persons}})
  }
  return result
}
