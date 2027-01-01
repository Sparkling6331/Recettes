import test from 'node:test'
import assert from 'node:assert/strict'
import recipes from './fixtures/recipes.json' with {type:'json'}
import { weekOf, dayKey, shoppingFor, reminder } from '../src/planner.ts'
import { mergeMarks } from '../src/sync/merge.ts'

test('deux cuissons hors ligne se cumulent une seule fois', () => {
  const a = {cookedCount:6,cookingEvents:['a']}
  const b = {cookedCount:6,cookingEvents:['b']}
  const both = mergeMarks(a,b)
  assert.equal(both.cookedCount,7)
  assert.deepEqual(mergeMarks(both,b),both)
})

test('semaine, quantités, réserves et alarme calendrier', () => {
  const days = weekOf(new Date(2027,0,3),0)
  assert.equal(dayKey(days[0]),'2026-12-28')
  const week = {midi:{id:recipes[0].id,servings:8}}
  assert.equal(shoppingFor(week,recipes,[])[0].qty,4)
  assert.ok(!shoppingFor(week,recipes,['AUBERGINE']).some(i => i.name === 'aubergine'))
  assert.match(reminder('2027-01-03T19:00','Tarte',12),/TRIGGER:-PT12H/)
})

import { generate, needs, rank, reconcile } from '../src/family.ts'
import { mergeShoppingItems } from '../src/shopping.ts'
import { webRecipe } from '../src/webRecipe.ts'

test('URL structurée, sections imbriquées et quantités françaises',()=>{
  const data = {'@graph':[{'@type':'Recipe',name:'Pain',recipeYield:'6 parts',recipeIngredient:['0,5 kg de farine'],recipeInstructions:[{itemListElement:[{text:'Mélanger'}]}],prepTime:'PT1H10M'}]}
  const r=webRecipe('<script type="application/ld+json">'+JSON.stringify(data)+'</script>','https://example.org')
  assert.deepEqual([r.title,r.servings,r.ingredients[0].qty,r.steps[0].text,r.prep],['Pain',6,0.5,'Mélanger',70])
  assert.throws(()=>webRecipe('incomplet',''))
})

test('stock déduit une seule fois, restes exclus et courses sans cumul',()=>{
  const r={...recipes[0],ingredients:[{...recipes[0].ingredients[0],name:'farine',unit:'g',qty:200}]}
  const meal={id:r.id,servings:r.servings},today='2027-01-03'
  const stock=[{name:'farine',unit:'kg',qty:0.25,expiry:today}]
  const list=needs({a:meal,b:meal,c:{...meal,leftover:true}},[r],stock,today)
  assert.equal(list[0].qty,150)
  assert.equal(needs({"2027-01-04T12:00":meal},[r],stock,today)[0].qty,200)
  assert.equal(rank([r],stock,today)[0].score,100)
  assert.equal(rank([r],stock,'2027-01-04')[0].score,0)
  const first=reconcile([],list,today)
  const mixed=mergeShoppingItems(first,[{name:'farine',qty:40,unit:'g'}])
  assert.equal(mixed.length,2)
  assert.deepEqual(reconcile(mixed,list,today).map(i=>i.qty),[40,150])
  assert.deepEqual(reconcile(mixed,[],today).map(i=>i.qty),[40])
})

test('génération sur sept jours en conservant le repas déjà choisi',()=>{
  const days=weekOf(new Date(2027,0,4),0)
  const slot='2027-01-04T12:00'
  const rows=generate(days,{[slot]:{id:recipes[0].id,servings:2}},recipes,[],3,0,'2027-01-04')
  assert.equal(rows.length,13)
  assert.ok(rows.every(r=>r.id!==slot && r.meal.servings===3))
})
