import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openDb } from '../src/db.ts'
import { formatRecipeText } from '../src/share.ts'
import {
  addManualShoppingItem,
  addRecipeToShopping,
  clearCheckedShopping,
  formatShoppingAmount,
  formatShoppingText,
  guessAisle,
  mergeShoppingItems,
  parseManualItem,
  readShopping,
  toggleShoppingItem,
} from '../src/shopping.ts'

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url)))

test('fusionne les quantités compatibles (g+kg, cl+l, pièces) et sépare les unités incompatibles', () => {
  const merged = mergeShoppingItems([], [
    { name: 'beurre', plural: 'beurre', qty: 80, unit: 'g', source: 'Tarte' },
    { name: 'beurre', plural: 'beurre', qty: 0.5, unit: 'kg', source: 'Brioche' },
    { name: 'lait', plural: 'lait', qty: 25, unit: 'cl', source: 'Crêpes' },
    { name: 'lait', plural: 'lait', qty: 1, unit: 'l', source: 'Flan' },
    { name: 'oignon', plural: 'oignons', qty: 2, unit: '', source: 'Ratatouille' },
    { name: 'oignons', plural: 'oignons', qty: 1, unit: '', source: 'Velouté' },
    { name: 'tomate', plural: 'tomates', qty: 2, unit: '', source: 'Salade' },
    { name: 'tomate', plural: 'tomates', qty: 600, unit: 'g', source: 'Sauce' },
  ])
  const butter = merged.find(i => i.name === 'beurre')
  const milk = merged.find(i => i.name === 'lait')
  const onion = merged.find(i => i.name === 'oignon')
  const tomatoes = merged.filter(i => i.name === 'tomate')

  assert.equal(formatShoppingAmount(butter), '580 g')
  assert.deepEqual(butter.sources, ['Tarte', 'Brioche'])
  assert.equal(formatShoppingAmount(milk), '1,25 l')
  assert.equal(formatShoppingAmount(onion), '3')
  assert.equal(tomatoes.length, 2)
})

test('classe les ingrédients par rayon et parse la saisie libre', () => {
  assert.equal(guessAisle('tomates mûres'), 'Fruits & légumes')
  assert.equal(guessAisle('beurre'), 'Crémerie & œufs')
  assert.equal(guessAisle('saumon frais'), 'Boucherie & poisson')
  assert.equal(guessAisle('chocolat noir'), 'Épicerie & boulangerie')

  assert.deepEqual(parseManualItem('200 g de farine'), { name: 'farine', plural: 'farine', qty: 200, unit: 'g' })
  assert.deepEqual(parseManualItem('2 l de lait'), { name: 'lait', plural: 'lait', qty: 2, unit: 'l' })
  assert.deepEqual(parseManualItem('Pain de campagne'), { name: 'Pain de campagne', plural: 'Pain de campagne', qty: null, unit: '' })
})

test('ajoute une recette adaptée aux courses en ignorant les ingrédients déjà cochés, puis nettoie les cochés', async () => {
  const db = openDb('shopping-test')
  const rata = fixtures.find(r => r.id === 'rata')
  const veloute = fixtures.find(r => r.id === 'potimarron')

  // Ratatouille pour 8 personnes (x2), avec l'aubergine déjà cochée sur la fiche.
  const first = await addRecipeToShopping(rata, 8, ['rata-i1'], db)
  assert.equal(first.added, 6)
  assert.equal(first.skipped, 1)

  // Ajoute le velouté : l'oignon (4 + 1 = 5) se cumule !
  await addRecipeToShopping(veloute, 4, [], db)
  await addManualShoppingItem('500 g de farine', db)
  const list = await readShopping(db)
  const onion = list.find(i => i.name === 'oignon')
  assert.equal(onion.qty, 5)
  assert.deepEqual(onion.sources, ['Ratatouille confite', 'Velouté de potimarron'])

  await toggleShoppingItem(onion.id, db)
  const text = formatShoppingText(await readShopping(db))
  assert.match(text, /Liste de courses/)
  assert.match(text, /500 g farine/)
  assert.doesNotMatch(text, /oignons/)

  await clearCheckedShopping(db)
  assert.equal((await readShopping(db)).some(i => i.id === onion.id), false)
})

test('formate une recette proprement en texte brut avec quantités adaptées', () => {
  const mousse = fixtures.find(r => r.id === 'mousse')
  const text = formatRecipeText(mousse, 12)
  assert.match(text, /^Mousse au chocolat\nPour 12 personnes/)
  assert.match(text, /- 400 g chocolat noir/)
  assert.match(text, /1\. Fais fondre 400 g de chocolat noir au bain-marie\. \(5 min\)/)
})

test('saisie libre : l’unité est un mot entier, jamais le début du nom', () => {
  const read = text => { const { qty, unit, name } = parseManualItem(text); return [qty, unit, name] }
  assert.deepEqual(read('1 litre de lait'), [1, 'l', 'lait'])
  assert.deepEqual(read('2 laitues'), [2, '', 'laitues'])
  assert.deepEqual(read('3 gousses d’ail'), [3, '', 'gousses d’ail'])
  assert.deepEqual(read('1 gâteau'), [1, '', 'gâteau'])
  assert.deepEqual(read('1 clémentine'), [1, '', 'clémentine'])
  assert.deepEqual(read('200g farine'), [200, 'g', 'farine'])
  assert.deepEqual(read('2 c. à s. d’huile'), [2, 'c. à s.', 'huile'])
  assert.deepEqual(read('1/2 pastèque'), [0.5, '', 'pastèque'])
})

test('un article coché est acheté : un nouvel ajout ne redemande que le nouveau besoin', () => {
  const bought = mergeShoppingItems([], [{ name: 'farine', qty: 200, unit: 'g', source: 'Crêpes' }]).map(i => ({ ...i, checked: true }))
  const [flour] = mergeShoppingItems(bought, [{ name: 'farine', qty: 100, unit: 'g', source: 'Tarte' }, { name: 'farine', qty: 50, unit: 'g', source: 'Flan' }])
  assert.deepEqual([flour.qty, flour.checked, flour.sources], [150, false, ['Tarte', 'Flan']])
})

test('rayons : mots en s, et noms composés', () => {
  for (const name of ['petits pois', 'radis', 'poireaux']) assert.equal(guessAisle(name), 'Fruits & légumes', name)
  for (const name of ['pois chiches', 'lait de coco', 'chocolat au lait', 'sauce tomate']) assert.equal(guessAisle(name), 'Épicerie & boulangerie', name)
})
