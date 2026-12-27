import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exportBackup, importBackup, missingPhotos, parseBackup } from '../src/backup.ts'
import { openDb } from '../src/db.ts'
import { check } from '../src/importFormat.ts'
import { addStarterRecipes, starterRecipes } from '../src/starterRecipes.ts'

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url)))

test('exporter puis restaurer une sauvegarde retrouve recettes, notes, catégories et photos citées', async () => {
  const source = openDb('backup-src')
  const img = new Uint8Array([1, 2, 3, 4, 255]).buffer
  await source.recipes.add({ ...fixtures[0], photos: ['photo-1'], updatedAt: 100 })
  await source.notes.add({ id: 'n1', recipeId: fixtures[0].id, stepId: null, author: 'Camille', text: 'Excellent !', createdAt: 50, updatedAt: 100 })
  await source.categories.add({ id: 'brunch', name: 'Brunch', order: 20, updatedAt: 100 })
  await source.photos.bulkAdd([
    { id: 'photo-1', data: img, queued: 0 },
    { id: 'orphan', data: img, queued: 0 },
  ])

  const exported = await exportBackup(source)
  assert.equal(exported.app, 'recettes-backup')
  assert.equal(exported.version, 1)
  assert.deepEqual(Object.keys(exported.photos), ['photo-1'])

  const parsed = parseBackup(JSON.stringify(exported))
  const target = openDb('backup-dst')
  const summary = await importBackup(parsed, target)
  assert.deepEqual(summary, { recipes: 1, notes: 1, categories: 1, photos: 1 })
  assert.equal((await target.recipes.get(fixtures[0].id))?.title, fixtures[0].title)
  assert.equal((await target.notes.get('n1'))?.text, 'Excellent !')
  assert.equal((await target.categories.get('brunch'))?.name, 'Brunch')
  assert.deepEqual(new Uint8Array((await target.photos.get('photo-1')).data), new Uint8Array([1, 2, 3, 4, 255]))
})

test('importer une sauvegarde ne remplace pas une recette locale plus récente', async () => {
  const db = openDb('backup-merge')
  await db.recipes.add({ ...fixtures[0], title: 'Version récente', updatedAt: 500 })
  const old = parseBackup(JSON.stringify({
    app: 'recettes-backup', version: 1, exportedAt: '2026-12-27T00:00:00Z',
    recipes: [{ ...fixtures[0], title: 'Ancienne version', updatedAt: 100 }, { ...fixtures[1], updatedAt: 200 }],
    notes: [], categories: [], photos: {},
  }))
  const summary = await importBackup(old, db)
  assert.equal(summary.recipes, 1)
  assert.equal((await db.recipes.get(fixtures[0].id))?.title, 'Version récente')
  assert.equal((await db.recipes.get(fixtures[1].id))?.title, fixtures[1].title)
})

test('parseBackup rejette les fichiers invalides', () => {
  assert.throws(() => parseBackup('pas du json'), /valide/)
  assert.throws(() => parseBackup(JSON.stringify({ app: 'autre', version: 1 })), /non reconnu/)
  assert.throws(() => parseBackup(JSON.stringify({ app: 'recettes-backup', version: 1, recipes: null })), /incomplète/)
})

test('les 3 recettes d’exemple sont complètes, valides et ajoutables à une base vide', async () => {
  const list = starterRecipes()
  assert.equal(list.length, 3)
  for (const r of list) assert.deepEqual(check(r), [], `problème dans ${r.title}`)
  const db = openDb('starter-test')
  await addStarterRecipes(db)
  assert.equal(await db.recipes.count(), 3)
})

test('la sauvegarde va chercher dans le Drive les photos absentes de l’appareil, et compte celles qui manquent', async () => {
  const db = openDb('backup-drive'), img = new Uint8Array([7, 8]).buffer
  await db.recipes.add({ ...fixtures[0], photos: ['ici', 'drive', 'perdue'], steps: [] })
  await db.photos.add({ id: 'ici', data: img, queued: 0 })
  const steps = []
  const backup = await exportBackup(db, (done, total) => steps.push(`${done}/${total}`), async id => (id === 'drive' ? img : null))
  assert.deepEqual(Object.keys(backup.photos).sort(), ['drive', 'ici'])
  assert.equal(missingPhotos(backup), 1)
  assert.deepEqual(steps, ['1/3', '2/3', '3/3'])
})

test('Drive injoignable : la sauvegarde n’essaie pas chaque photo', async () => {
  const db = openDb('backup-offline')
  await db.recipes.add({ ...fixtures[0], photos: Array.from({ length: 50 }, (_, i) => `p${i}`), steps: [] })
  let tries = 0
  const backup = await exportBackup(db, undefined, async () => { tries++; throw new Error('réseau') })
  assert.equal(missingPhotos(backup), 50)
  assert.ok(tries < 10, `${tries} essais`)
})

test('restaurer une recette supprimée pour de bon : elle est plus récente que sa suppression', async () => {
  const db = openDb('backup-revive')
  await db.syncMeta.put({ key: 'deleted', value: { recipes: { [fixtures[0].id]: 500 }, notes: {}, categories: {} } })
  await importBackup({ app: 'recettes-backup', version: 1, exportedAt: '', recipes: [{ ...fixtures[0], updatedAt: 100 }], notes: [], categories: [], photos: {} }, db)
  assert.equal((await db.recipes.get(fixtures[0].id)).updatedAt, 501)
})

test('un cœur ou une cuisson ne change pas la date de la recette, une correction oui', async () => {
  const db = openDb('marks')
  await db.recipes.add({ ...fixtures[0], updatedAt: 100 })
  const edit = change => db.recipes.where('id').equals(fixtures[0].id).modify(change)
  await edit(r => { r.favorite = true; r.favoriteAt = 5; r.cookedCount = 1; r.lastCookedAt = 6 })
  assert.equal((await db.recipes.get(fixtures[0].id)).updatedAt, 100)
  await edit(r => { r.title = 'Autre' })
  assert.ok((await db.recipes.get(fixtures[0].id)).updatedAt > 100)
})
