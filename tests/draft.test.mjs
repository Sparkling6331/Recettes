import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openDb } from '../src/db.ts'
import { cleanPhotos, clearDraft, loadDraft, saveDraft } from '../src/draft.ts'
import { addUse, emptyRecipe, removeIngredient, removeUse, replaceRecipe, restShare } from '../src/edit.ts'
import { check } from '../src/importFormat.ts'
import { groupNotes } from '../src/notes.ts'
import { scaled } from '../src/quantities.ts'

const tarte = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url))).find(r => r.id === 'citron')
const text = (r, i) => scaled(r, r.servings).steps[i].map(x => x.qty ?? x).join('')

test('un brouillon est relu après réouverture de la base', async () => {
  const a = openDb('brouillons')
  await saveDraft('import', { text: 'collé', recipe: tarte }, a)
  a.close()
  const b = openDb('brouillons')
  assert.deepEqual(await loadDraft('import', b), { text: 'collé', recipe: tarte })
  await clearDraft('import', b)
  assert.equal(await loadDraft('import', b), null)
})

test('les photos d’un brouillon abandonné sont effacées, les autres gardées', async () => {
  const db = openDb('menage'), photo = id => ({ id, data: new ArrayBuffer(1), queued: 1 })
  await db.photos.bulkAdd(['recette', 'brouillon', 'abandonnee'].map(photo))
  await db.recipes.add({ ...tarte, photos: ['recette'] })
  await saveDraft('edit:citron', { ...tarte, photos: ['brouillon'] }, db)
  await cleanPhotos(db)
  assert.deepEqual((await db.photos.toCollection().primaryKeys()).sort(), ['brouillon', 'recette'])
})

test('remplacer une recette garde son identifiant, ses photos et toutes ses notes', () => {
  const old = { ...tarte, photos: ['p1'], steps: tarte.steps.map((s, i) => ({ ...s, photos: i === 1 ? ['p2'] : [] })) }
  const next = { ...tarte, id: 'neuf', title: 'Tarte', photos: ['p3'], steps: tarte.steps.map((s, i) => ({ ...s, id: `neuf-${i}` })) }
  const r = replaceRecipe(old, next)
  assert.equal(r.id, 'citron')
  assert.equal(r.title, 'Tarte')
  assert.deepEqual(r.photos, ['p1', 'p3', 'p2'])
  const note = (id, stepId) => ({ id, recipeId: 'citron', stepId, author: 'A', text: 't', createdAt: 1 })
  const g = groupNotes(r, [note('a', null), note('b', old.steps[0].id)])
  assert.deepEqual([g.recipe.length, g.orphans.length], [1, 1])
})

test('ajouter une quantité à l’endroit du curseur, avec ce qui reste', () => {
  const r = { ...tarte, steps: [...tarte.steps.slice(0, 3), { ...tarte.steps[3], text: 'Monte {1} doucement.', uses: [tarte.steps[3].uses[0]] }] }
  const sugar = tarte.ingredients[2].id
  assert.equal(restShare(r, sugar), .5)
  const next = addUse(r, 3, sugar, 'Monte {1}'.length)
  assert.equal(next.steps[3].text, 'Monte {1} {2} doucement.')
  assert.equal(text(next, 3), 'Monte 2 blancs 100 g de sucre doucement.')
  assert.deepEqual(check(next), [])
})

test('retirer une quantité retire son repère et renumérote les suivants', () => {
  const r = removeUse(tarte, 1, 1)
  assert.equal(r.steps[1].text, 'Fouette le jus et les zestes de {1} avec et {2}, puis épaissis à feu doux avec {3}.')
  assert.equal(r.steps[1].uses.length, 3)
})

test('retirer un ingrédient le retire de toutes les étapes, même cité deux fois dans la même', () => {
  const sugar = tarte.ingredients[2].id
  const twice = { ...tarte, steps: tarte.steps.map((s, i) => i === 3 ? { ...s, text: `${s.text} {3}`, uses: [...s.uses, { ing: sugar, share: 0 }] } : s) }
  const r = removeIngredient(twice, sugar)
  assert.equal(r.ingredients.length, 4)
  assert.ok(r.steps.every(s => s.uses.every(u => u.ing !== sugar)))
  assert.deepEqual(check(r).filter(i => i.level === 'block'), [])
})

test('une recette vide dit ce qui manque', () =>
  assert.deepEqual(check(emptyRecipe()).filter(i => i.level === 'block').map(i => i.field).sort(), ['category', 'ingredients.0.name', 'steps.0.text', 'title']))
