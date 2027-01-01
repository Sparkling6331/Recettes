import test from 'node:test'
import assert from 'node:assert/strict'
import { detectDeletions, emptyPer, forUpload, mergeSnapshots, parseSnapshot } from '../src/sync/merge.ts'

const snap = (notes = [], deleted = {}) => ({
  app: 'recettes', version: 3,
  tables: { ...emptyPer(() => []), notes },
  deleted: { ...emptyPer(() => ({})), notes: deleted },
})
const ids = s => s.tables.notes.map(r => r.id)

test('deux notes ajoutées en même temps sont gardées', () =>
  assert.deepEqual(ids(mergeSnapshots(snap([{ id: 'a', updatedAt: 5 }]), snap([{ id: 'b', updatedAt: 5 }]))), ['a', 'b']))

test('la modification la plus récente gagne, dans les deux sens', () => {
  const a = snap([{ id: 'a', updatedAt: 9, text: 'neuf' }]), b = snap([{ id: 'a', updatedAt: 5, text: 'vieux' }])
  assert.equal(mergeSnapshots(a, b).tables.notes[0].text, 'neuf')
  assert.equal(mergeSnapshots(b, a).tables.notes[0].text, 'neuf')
})

test('une suppression se propage, sauf si la ligne est modifiée ensuite', () => {
  assert.deepEqual(ids(mergeSnapshots(snap([], { a: 8 }), snap([{ id: 'a', updatedAt: 5 }]))), [])
  const kept = mergeSnapshots(snap([], { a: 8 }), snap([{ id: 'a', updatedAt: 9 }]))
  assert.deepEqual(ids(kept), ['a'])
  assert.deepEqual(kept.deleted.notes, {})
})

test('une ligne absente du Drive sans marque de suppression n’est jamais perdue', () =>
  assert.deepEqual(ids(mergeSnapshots(snap([{ id: 'a', updatedAt: 5 }]), snap())), ['a']))

test('seules les lignes déjà connues comptent comme supprimées', () =>
  assert.deepEqual(detectDeletions(snap([{ id: 'a' }]).tables, { notes: { a: 5, b: 5 } }, snap().deleted, 50).notes, { b: 50 }))

test('une suppression compte même si l’horloge du téléphone retarde', () =>
  assert.deepEqual(detectDeletions(snap().tables, { notes: { b: 90 } }, snap().deleted, 50).notes, { b: 90 }))

test('la fusion est stable et identique sur les deux appareils', () => {
  const a = snap([{ id: 'a', updatedAt: 5 }, { id: 'c', updatedAt: 2 }], { b: 7 })
  const b = snap([{ id: 'b', updatedAt: 6 }, { id: 'c', updatedAt: 4 }])
  const m = mergeSnapshots(a, b)
  assert.deepEqual(m, mergeSnapshots(b, a))
  assert.deepEqual(m, mergeSnapshots(m, b))
})

test('une catégorie de départ non modifiée n’est pas envoyée', () => {
  const s = snap()
  s.tables.categories = [{ id: 'plats', updatedAt: 0 }, { id: 'desserts', updatedAt: 3 }]
  assert.deepEqual(forUpload(s).tables.categories.map(c => c.id), ['desserts'])
})

test('un fichier illisible, étranger ou plus récent est refusé', () => {
  for (const t of ['', '{}', 'null', '{"app":"manger","version":1,"tables":{},"deleted":{}}', '{"app":"recettes","version":1,"tables":{"notes":3},"deleted":{}}', '{"app":"recettes","version":1,"tables":{"notes":[{}]},"deleted":{}}']) {
    assert.throws(() => parseSnapshot(t), undefined, t)
  }
  assert.throws(() => parseSnapshot('{"app":"recettes","version":5,"tables":{},"deleted":{}}'), /Mets l’app à jour/)
})

test('la base vide créée par le test de connexion est lisible', () =>
  assert.deepEqual(parseSnapshot('{"app":"recettes","version":1,"tables":{},"deleted":{}}'), { ...snap(), version: 1 }))

const book = (...recipes) => ({ ...snap(), tables: { ...snap().tables, recipes } })
const both = (a, b) => [mergeSnapshots(a, b), mergeSnapshots(b, a)].map(s => s.tables.recipes[0])

test('un cœur ou une cuisson, même plus récents, n’écrasent pas la correction d’un autre', () => {
  const old = { id: 'r', title: 'Tate', updatedAt: 100 }
  for (const r of both(book({ ...old, title: 'Tarte', updatedAt: 200 }), book({ ...old, favorite: true, favoriteAt: 300, cookedCount: 1, lastCookedAt: 310 }))) {
    assert.deepEqual(r, { id: 'r', title: 'Tarte', updatedAt: 200, favorite: true, favoriteAt: 300, cookedCount: 1, lastCookedAt: 310 })
  }
})

test('un cœur retiré plus tard reste retiré', () => {
  for (const r of both(book({ id: 'r', updatedAt: 100, favorite: true, favoriteAt: 5 }), book({ id: 'r', updatedAt: 100, favoriteAt: 9 }))) assert.equal(r.favorite, undefined)
})

test('un ancien livre reste lisible et un stock mal formé est refusé',()=>{
  const data = parseSnapshot('{"app":"recettes","version":2,"tables":{},"deleted":{}}')
  assert.deepEqual(data.tables.family,[])
  assert.equal(forUpload(data).version,2)
  data.tables.family.push({id:'s',updatedAt:10})
  assert.equal(forUpload(data).version,3)
  assert.throws(()=>parseSnapshot(JSON.stringify(data)),/réserves/)
})

test('le dictionnaire active le format 4 et contrôle les entrées reçues',()=>{
  const data=snap()
  const row={id:'voix/sel',voice:{term:'Sel',reading:'sèl'},updatedAt:1}
  data.tables.family.push(row)
  assert.equal(forUpload(data).version,4)
  assert.equal(parseSnapshot(JSON.stringify(forUpload(data))).tables.family.length,1)
  row.voice.reading=42
  assert.throws(()=>parseSnapshot(JSON.stringify(forUpload(data))),/illisibles/)
})
