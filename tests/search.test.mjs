import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { allTags, search } from '../src/search.ts'

const all = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url)))
const titles = (query, category = null, options = {}) => search(all, query, category, options).map(x => x.recipe.title)
const withIngredient = name => ({ ...all[0], title: 'Essai', ingredients: [{ ...all[0].ingredients[0], name, plural: name }] })

test('ingrédient, pluriel, accents', () => {
  assert.deepEqual(titles('tomate'), ['Ratatouille confite'])
  assert.deepEqual(search(all, 'tomate', null)[0].hits, ['tomates mûres'])
  assert.deepEqual(titles('Tomates courgette'), ['Ratatouille confite'])
  assert.deepEqual(titles('creme'), ['Velouté de potimarron'])
  assert.deepEqual(titles('oeuf'), ['Tarte au citron meringuée', 'Mousse au chocolat'])
  assert.equal(search([withIngredient('chou')], 'choux', null).length, 1)
})
test('titre et ingrédient se combinent, sans fausse mention', () => {
  assert.deepEqual(titles('mousse œufs'), ['Mousse au chocolat'])
  assert.deepEqual(search(all, 'ratatouille', null)[0].hits, [])
})
test('seul le début d’un mot compte', () => assert.deepEqual(search([withIngredient('chorizo')], 'riz', null), []))
test('mots de liaison ignorés', () => {
  assert.deepEqual(titles('huile d’olive'), ['Ratatouille confite'])
  assert.deepEqual(titles("tarte à l'oeuf"), ['Tarte au citron meringuée'])
})
test('catégorie et recherche se combinent', () => {
  assert.equal(titles('').length, 4)
  assert.equal(titles('', 'desserts').length, 2)
  assert.deepEqual(titles('beurre', 'desserts'), ['Tarte au citron meringuée'])
  assert.deepEqual(titles('tomate', 'desserts'), [])
})
test('favoris, filtre rapide (<= 30 min actif), étiquettes et tris', () => {
  const tagged = [
    { ...all[0], favorite: true, tags: ['Végétarien', 'Été'], updatedAt: 100, cookedCount: 1 },
    { ...all[1], tags: ['Fête'], updatedAt: 400, cookedCount: 5 },
    { ...all[2], tags: ['végétarien', 'Hiver'], updatedAt: 200, cookedCount: 2 },
    { ...all[3], favorite: true, tags: ['Rapide'], updatedAt: 300, cookedCount: 0 },
  ]
  assert.deepEqual(allTags(tagged), ['Été', 'Fête', 'Hiver', 'Rapide', 'Végétarien'])
  assert.deepEqual(search(tagged, '', null, { favorites: true }).map(x => x.recipe.id), ['rata', 'mousse'])
  // Mousse au chocolat : 20 min actif (+ 3 h repos) -> passe le filtre rapide !
  assert.deepEqual(search(tagged, '', null, { quick: true }).map(x => x.recipe.id), ['mousse'])
  assert.deepEqual(search(tagged, '', null, { tag: 'Végétarien' }).map(x => x.recipe.id), ['rata', 'potimarron'])
  assert.deepEqual(search(tagged, 'vegetarien', null).map(x => x.recipe.id), ['rata', 'potimarron'])
  assert.deepEqual(search(tagged, '', null, { sort: 'recent' }).map(x => x.recipe.id), ['citron', 'mousse', 'potimarron', 'rata'])
  assert.deepEqual(search(tagged, '', null, { sort: 'fast' }).map(x => x.recipe.id), ['mousse', 'potimarron', 'citron', 'rata'])
  assert.deepEqual(search(tagged, '', null, { sort: 'cooked' }).map(x => x.recipe.id), ['citron', 'potimarron', 'rata', 'mousse'])
})

test('filtres avancés cumulés et durée incluant le repos',()=>{
  const r={...all[0],photos:['p'],prep:5,cook:10,rest:60}
  const options={photo:true,untried:true,total:75,difficulty:r.difficulty,cost:r.cost,maxMinutes:15}
  assert.equal(search([r], '',null,options).length,1)
  for(const change of [{rest:61},{photos:[]},{cookedCount:1},{rest:null},{cook:16},{difficulty:null},{cost:null}]){
    assert.equal(search([{...r,...change}],'',null,options).length,0)
  }
})
