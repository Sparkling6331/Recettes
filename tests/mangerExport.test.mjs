import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { toManger } from '../src/mangerExport.ts'

const tarte = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url))).find(r => r.id === 'citron')
const change = (i, more) => ({ ...tarte, ingredients: tarte.ingredients.map((x, k) => (k === i ? { ...x, ...more } : x)) })

test('la tarte donne ses 5 ingrédients pour les personnes d’origine', () => {
  const { text, missing } = toManger(tarte), out = JSON.parse(text)
  assert.deepEqual(missing, [])
  assert.deepEqual([out.app, out.type, out.version, out.name, out.servings], ['recettes', 'recette', 1, 'Tarte au citron meringuée', 6])
  assert.equal(out.ingredients.length, 5)
  assert.deepEqual(out.ingredients[2], { name: 'sucre', quantity: 200, calories: 800, proteins: 0, carbs: 200, fats: 0 })
  assert.equal(out.ingredients[3].name, 'œufs')
})
test('poids ou valeur manquante : signalé, exporté avec 0', () => {
  for (const more of [{ grams: null }, { protein: null }]) {
    const { text, missing } = toManger(change(1, more))
    assert.deepEqual(missing, ['citrons jaunes'])
    assert.equal(JSON.parse(text).ingredients.length, 5)
  }
  assert.equal(JSON.parse(toManger(change(1, { grams: null })).text).ingredients[1].quantity, 0)
})
test('« à volonté » sans poids : ni exporté ni signalé', () => {
  const { text, missing } = toManger(change(1, { qty: null, grams: null, kcal: null }))
  assert.deepEqual(missing, [])
  assert.equal(JSON.parse(text).ingredients.length, 4)
})
