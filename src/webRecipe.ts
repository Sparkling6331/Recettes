import { emptyIngredient, emptyRecipe, emptyStep } from './edit.ts'
import { parseManualItem } from './shopping.ts'
import { MAX_SERVINGS } from './quantities.ts'

type Node = Record<string,unknown>
const object = (v:unknown):v is Node => !!v && typeof v === 'object' && !Array.isArray(v)
function find(value:unknown, depth=0):Node|undefined {
  if(depth>12) return
  if(object(value) && [value['@type']].flat().some(t=>typeof t==='string' && /(^|\/)Recipe$/i.test(t))) return value
  const children = Array.isArray(value)?value:object(value)?[value['@graph'],value.mainEntity,value.itemListElement,value.item]:[]
  for(const child of children){
    const match=find(child,depth+1)
    if(match) return match
  }
}
function clean(v:unknown){
  return typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ').trim():''
}
function steps(v:unknown,depth=0):string[]{
  if(depth>10) return []
  if(Array.isArray(v))return v.flatMap(x=>steps(x,depth+1))
  if(object(v)) return steps(v.itemListElement ?? v.text ?? v.name,depth+1)
  return [clean(v)].filter(Boolean)
}
function minutes(v:unknown){
  const m=clean(v).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i)
  return m ? Number(m[1]||0)*60+Number(m[2]||0)+Math.ceil(Number(m[3]||0)/60):null
}
export function webRecipe(html:string,source:string){
  const scripts=html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json[^"']*["'][^>]*>([\s\S]*?)<\/script\s*>/gi)
  for(const script of scripts){
    let data:Node|undefined
    try { data=find(JSON.parse(script[1])) } catch { continue }
    if(!data) continue
    const ingredients = Array.isArray(data.recipeIngredient)?data.recipeIngredient.map(clean).filter(Boolean):[]
    const instructions=steps(data.recipeInstructions)
    if(!ingredients.length || !instructions.length || !clean(data.name))continue
    const prep=minutes(data.prepTime),cook=minutes(data.cookTime),total=minutes(data.totalTime)
    const servings=Number(String(data.recipeYield).match(/\d+/)?.[0])
    return {...emptyRecipe(),title:clean(data.name),source,prep,cook,
      rest:total!==null && prep!==null && cook!==null && total>=prep+cook?total-prep-cook:null,
      servings:servings>=1 && servings<=MAX_SERVINGS?servings:4,
      ingredients:ingredients.map(line=>{
        const item=parseManualItem(line)!
        return {...emptyIngredient(),name:item.name,plural:item.name,qty:item.qty,unit:item.unit}
      }),
      steps:instructions.map(text=>({...emptyStep(),text}))}
  }
  throw new Error('Aucune recette structurée complète trouvée. Utilise la demande à copier ci-dessous.')
}
