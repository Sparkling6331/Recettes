import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exportBackup, importBackup, openBackup } from '../src/backup.ts'
import { openDb } from '../src/db.ts'
import { check } from '../src/importFormat.ts'
import { addStarterRecipes, starterRecipes } from '../src/starterRecipes.ts'
import { createZip, openZip } from '../src/zip.ts'

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url)))
const json = value => new Blob([typeof value === 'string' ? value : JSON.stringify(value)])
const paths = async file => [...(await openZip(file)).keys()]
const raw = values => new Uint8Array(values).buffer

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
  assert.match(exported.file.name, /^recettes-sauvegarde-.*\.zip$/)
  const folder = fixtures[0].title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  assert.deepEqual(await paths(exported.file), ['recettes.json', `photos/${folder}/photo-1.jpg`], 'une photo, un fichier, au nom de sa recette')

  const parsed = await openBackup(exported.file)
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
  const old = await openBackup(json({
    app: 'recettes-backup', version: 1, exportedAt: '2026-12-27T00:00:00Z',
    recipes: [{ ...fixtures[0], title: 'Ancienne version', updatedAt: 100 }, { ...fixtures[1], updatedAt: 200 }],
    notes: [], categories: [], photos: {},
  }))
  const summary = await importBackup(old, db)
  assert.equal(summary.recipes, 1)
  assert.equal((await db.recipes.get(fixtures[0].id))?.title, 'Version récente')
  assert.equal((await db.recipes.get(fixtures[1].id))?.title, fixtures[1].title)
})

test('les anciennes sauvegardes, en un seul fichier JSON, se relisent', async () => {
  const db = openDb('backup-old')
  const old = await openBackup(json({ app: 'recettes-backup', version: 1, exportedAt: '', recipes: [{ ...fixtures[0], photos: ['p1'] }], notes: [], categories: [], photos: { p1: btoa('image'), abimee: '%%' } }))
  assert.deepEqual(await importBackup(old, db), { recipes: 1, notes: 0, categories: 0, photos: 1 })
  assert.equal(new TextDecoder().decode((await db.photos.get('p1')).data), 'image')
})

test('une photo n’est lue qu’à son tour, et pas si elle est déjà là', async () => {
  const db = openDb('backup-lazy'), read = []
  await db.photos.add({ id: 'ici', data: raw([1]), queued: 0 })
  const photo = id => [id, async () => { read.push(id); if (id === 'abimee') throw new Error(); return raw([2]) }]
  const done = await importBackup({ recipes: [], notes: [], categories: [], photos: new Map(['ici', 'abimee', 'neuve'].map(photo)) }, db)
  assert.deepEqual([read, done.photos, (await db.photos.get('ici')).queued], [['abimee', 'neuve'], 1, 0])
})

test('ZIP refait à la main : dossier en plus, copies de macOS', async () => {
  const zip = createZip(), text = new TextEncoder().encode(JSON.stringify({ app: 'recettes-backup', version: 2, recipes: [], notes: [], categories: [] })).buffer
  zip.add('__MACOSX/sauvegarde/._recettes.json', raw([0]))
  zip.add('sauvegarde/', raw([]))
  zip.add('sauvegarde/recettes.json', text)
  zip.add('sauvegarde/photos/été/p1.jpg', raw([5]))
  const backup = await openBackup(zip.file('x.zip'))
  assert.deepEqual([...backup.photos.keys()], ['p1'])
  assert.deepEqual(new Uint8Array(await backup.photos.get('p1')()), new Uint8Array([5]))
})

test('fichiers invalides : message utile', async () => {
  await assert.rejects(openBackup(json('pas du json')), /valide/)
  await assert.rejects(openBackup(json({ app: 'autre', version: 1 })), /non reconnu/)
  await assert.rejects(openBackup(json({ app: 'recettes-backup', version: 1, recipes: null })), /incomplète/)
  const other = createZip()
  other.add('photo.jpg', raw([1]))
  await assert.rejects(openBackup(other.file('x.zip')), /valide/)
  await assert.rejects(openBackup(other.file('x.zip').slice(0, 40)), /incomplète/)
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
  assert.deepEqual((await paths(backup.file)).map(p => p.split('/').pop()).sort(), ['drive.jpg', 'ici.jpg', 'recettes.json'])
  assert.deepEqual([backup.photos, backup.missing], [2, 1])
  assert.deepEqual(steps, ['1/3', '2/3', '3/3'])
})

test('Drive injoignable : la sauvegarde n’essaie pas chaque photo', async () => {
  const db = openDb('backup-offline')
  await db.recipes.add({ ...fixtures[0], photos: Array.from({ length: 50 }, (_, i) => `p${i}`), steps: [] })
  let tries = 0
  const backup = await exportBackup(db, undefined, async () => { tries++; throw new Error('réseau') })
  assert.equal(backup.missing, 50)
  assert.ok(tries < 10, `${tries} essais`)
})

test('restaurer une recette supprimée pour de bon : elle est plus récente que sa suppression', async () => {
  const db = openDb('backup-revive')
  await db.syncMeta.put({ key: 'deleted', value: { recipes: { [fixtures[0].id]: 500 }, notes: {}, categories: {} } })
  await importBackup({ recipes: [{ ...fixtures[0], updatedAt: 100 }], notes: [], categories: [], photos: new Map() }, db)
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

test('une restauration préserve le cœur, les cuissons et signale les photos manquantes', async () => {
  const db = openDb('restauration-marques')
  const r = fixtures[0]
  await db.recipes.add({...r, updatedAt:100, favorite:true, favoriteAt:300, cookedCount:5})
  const result = await importBackup({recipes:[{...r, title:'Après', updatedAt:200,cookedCount:1, photos:['absente']}],notes:[],categories:[],photos:new Map()}, db)
  const saved = await db.recipes.get(r.id)
  assert.deepEqual([saved.title,saved.favorite,saved.cookedCount,result.missing],['Après',true,5,1])
  assert.equal((await db.syncMeta.get('versions/'+r.id)).value[0].title,r.title)
})

test('une recette incomplète bloque tout le fichier avant les écritures', async () => {
  const db = openDb('restauration-invalide')
  const bad = {id:'x', title:'Incomplète'}
  await assert.rejects(importBackup({recipes:[fixtures[0],bad], notes:[],categories:[],photos:new Map([['p',async()=>raw([1])]])},db),/Incomplète/)
  assert.equal(await db.photos.count(),0)
  assert.equal(await db.recipes.count(),0)
})

test('un octet altéré dans une photo ZIP est détecté', async () => {
  const zip = createZip()
  zip.add('p.jpg',raw([3,5,7]))
  const bytes = new Uint8Array(await zip.file('x.zip').arrayBuffer())
  bytes[35] ^= 1
  const files = await openZip(new Blob([bytes]))
  await assert.rejects(files.get('p.jpg')(), /endommagée/)
})
