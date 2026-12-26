import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { groupNotes } from '../src/notes.ts'

const tarte = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url))).find(r => r.id === 'citron')
let n = 0
const note = more => ({ id: `n${++n}`, recipeId: 'citron', stepId: null, author: 'A', text: 't', createdAt: n, ...more })

test('la note d’une étape supprimée reste visible', () => {
  const g = groupNotes({ ...tarte, steps: tarte.steps.slice(1) }, [note({ stepId: tarte.steps[0].id })])
  assert.equal(g.orphans.length, 1)
})
test('chaque note à sa place, de la plus ancienne à la plus récente', () => {
  const s = tarte.steps[1].id
  const g = groupNotes(tarte, [note({ text: 'b', createdAt: 9 }), note({ text: 'a', createdAt: 3 }), note({ stepId: s }), note({ recipeId: 'autre' })])
  assert.deepEqual(g.recipe.map(x => x.text), ['a', 'b'])
  assert.equal(g.byStep[s].length, 1)
  assert.equal(g.orphans.length, 0)
})
