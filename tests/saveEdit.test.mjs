import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openDb } from '../src/db.ts'
import { carryPhotos } from '../src/edit.ts'
import { mergeEdit, saveEdit } from '../src/saveEdit.ts'

const tarte = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url))).find(r => r.id === 'citron')
const step = (r, i, more) => ({ ...r, steps: r.steps.map((s, k) => (k === i ? { ...s, ...more } : s)) })

test('chacun son champ : les deux changements restent', () => {
  const { recipe, conflicts } = mergeEdit(tarte, { ...tarte, title: 'Moi' }, { ...tarte, cook: 50, updatedAt: 9 })
  assert.deepEqual([recipe.title, recipe.cook, conflicts], ['Moi', 50, []])
})
test('même champ des deux côtés : on demande', () => {
  const mine = { ...tarte, title: 'Moi' }, now = { ...tarte, title: 'Autre' }
  assert.deepEqual(mergeEdit(tarte, mine, now).conflicts, ['titre'])
  assert.equal(mergeEdit(tarte, mine, now, 'mine').recipe.title, 'Moi')
  assert.equal(mergeEdit(tarte, mine, now, 'theirs').recipe.title, 'Autre')
  assert.deepEqual(mergeEdit(tarte, mine, mine).conflicts, [])
})
test('ingrédients, étapes et personnes vont ensemble : leurs quantités se répondent', () => {
  const mine = { ...tarte, ingredients: tarte.ingredients.slice(1) }, now = step(tarte, 0, { text: 'Autre' })
  assert.deepEqual(mergeEdit(tarte, mine, now).conflicts, ['ingrédients et étapes'])
  assert.equal(mergeEdit(tarte, mine, now, 'theirs').recipe.ingredients.length, 5)
})
test('photos : ajouts et retraits des deux côtés', () => {
  const base = { ...tarte, photos: ['a', 'b', 'c'] }
  assert.deepEqual(mergeEdit(base, { ...base, photos: ['c', 'a', 'moi'] }, { ...base, photos: ['a', 'b', 'autre'] }).recipe.photos, ['a', 'moi', 'autre'])
})
test('photo ajoutée à une étape pendant que j’en change le texte', () => {
  const r = mergeEdit(tarte, step(tarte, 1, { text: 'Moi {1}' }), step(tarte, 1, { photos: ['p'] }))
  assert.deepEqual([r.recipe.steps[1].text, r.recipe.steps[1].photos, r.conflicts], ['Moi {1}', ['p'], []])
  const other = mergeEdit(tarte, step(tarte, 1, { photos: ['p'] }), step(tarte, 1, { text: 'Autre' }))
  assert.deepEqual([other.recipe.steps[1].text, other.recipe.steps[1].photos], ['Autre', ['p']])
})
test('photo ajoutée à une étape que je retire : elle rejoint la recette', () => {
  const r = mergeEdit(tarte, { ...tarte, steps: tarte.steps.slice(1) }, step(tarte, 0, { photos: ['p'] }))
  assert.deepEqual([r.recipe.steps.length, r.recipe.photos], [3, ['p']])
})

test('recette supprimée ailleurs : ma saisie devient une nouvelle recette, avec les photos encore là', async () => {
  const db = openDb('supprimee')
  await db.photos.add({ id: 'ici', data: new ArrayBuffer(1), queued: 0 })
  const mine = { ...tarte, title: 'Moi', photos: ['perdue', 'ici'] }
  const { recipe } = await saveEdit(tarte, mine, null, db)
  assert.notEqual(recipe.id, tarte.id)
  assert.deepEqual([recipe.title, recipe.photos, (await db.photos.get('ici')).queued], ['Moi', ['ici'], 1])
  assert.equal(await db.recipes.count(), 1)
})
test('en cas de conflit sans réponse, rien n’est enregistré', async () => {
  const db = openDb('conflit')
  await db.recipes.add({ ...tarte, title: 'Autre' })
  const r = await saveEdit(tarte, { ...tarte, title: 'Moi' }, null, db)
  assert.deepEqual([r.conflicts, r.recipe], [['titre'], null])
  assert.equal((await db.recipes.get('citron')).title, 'Autre')
})

test('réponse corrigée : toutes les photos suivent', () => {
  const old = { ...step(tarte, 1, { photos: ['e'] }), photos: ['c'] }
  assert.deepEqual([carryPhotos(old, tarte).photos, carryPhotos(old, tarte).steps[1].photos], [['c'], ['e']])
  assert.deepEqual(carryPhotos(old, { ...tarte, steps: tarte.steps.slice(1) }).photos, ['c', 'e'])
})

test('recette mise à la corbeille pendant ma saisie : l’enregistrer la remet dans le livre', async () => {
  const db = openDb('corbeille')
  await db.recipes.add({ ...tarte, deletedAt: Date.now() })
  const { recipe } = await saveEdit(tarte, { ...tarte, title: 'Moi' }, null, db)
  const kept = await db.recipes.get(tarte.id)
  assert.deepEqual([recipe.id, kept.title, 'deletedAt' in kept], [tarte.id, 'Moi', false])
})
