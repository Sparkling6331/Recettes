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
