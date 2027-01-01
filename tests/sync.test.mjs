import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { deleteRecipe, KEPT_DAYS, openDb, restoreRecipe, trashRecipe } from '../src/db.ts'
import { readLibrary } from '../src/library.ts'
import { ApiError } from '../src/sync/api.ts'
import { saveEdit } from '../src/saveEdit.ts'
import { addManualShoppingItem, clearCheckedShopping, dropSentShopping, readShopping, removeShoppingItem, toggleShoppingItem } from '../src/shopping.ts'
import { createEngine } from '../src/sync/engine.ts'
import { loadPhoto, storePhoto } from '../src/sync/photos.ts'
import { loadScript, memoryStore } from './helpers/script.mjs'

const handle = loadScript()
let n = 0

/** Un appareil : sa base locale, et le vrai script au bout d'un réseau que l'on peut couper. */
function device(store) {
  const net = { code: 'bon', offline: false, broken: false, losesReplyOf: null, refuses: null, calls: [] }
  const callScript = async (action, fields) => {
    net.calls.push(action)
    if (net.offline) throw new ApiError('unreachable')
    if (net.broken || net.refuses === action) throw new ApiError('failure')
    const answer = handle({ ...fields, code: net.code, action }, { code: 'bon', store, lock: f => f() })
    if (net.losesReplyOf === action) { net.losesReplyOf = null; throw new ApiError('unreachable') }
    if (!answer.ok) throw new ApiError(answer.error)
    return answer
  }
  const db = openDb(`essai-${++n}`), engine = createEngine(db, () => net.unlinked ? null : callScript)
  return { db, engine, net, callScript, sync: () => engine.syncNow(), ids: async () => (await db.recipes.toArray()).map(r => r.id).sort() }
}
const recipe = (id, more = {}) => ({ id, title: id, category: 'plats', servings: 4, difficulty: null, cost: null, prep: null, cook: null, rest: null, source: '', ingredients: [], steps: [], photos: [], ...more })
const pair = () => { const store = memoryStore(); return { store, a: device(store), b: device(store) } }

test('ce que l’un ajoute arrive chez l’autre', async () => {
  const { a, b } = pair()
  await a.db.recipes.add(recipe('r1')); await a.sync(); await b.sync()
  assert.deepEqual(await b.ids(), ['r1'])
  assert.equal(b.engine.state().status, 'ok')
  assert.ok(b.engine.state().lastSync > 0)
})

test('les huit catégories de départ sont là, sans être envoyées', async () => {
  const { a, store } = pair()
  assert.equal(await a.db.categories.count(), 8)
  await a.db.recipes.add(recipe('r1')); await a.sync()
  assert.deepEqual(JSON.parse(store.read()).tables.categories, [])
  await a.db.categories.delete('sauces'); await a.sync()
  const b = device(store); await b.sync()
  assert.equal(await b.db.categories.count(), 7)
})

test('deux ajouts simultanés : conflit, relecture, rien n’est perdu', async () => {
  const { a, b } = pair()
  await a.db.recipes.add(recipe('r0')); await a.sync(); await b.sync()
  await a.db.recipes.add(recipe('r1')); await b.db.recipes.add(recipe('r2'))
  await Promise.all([a.sync(), b.sync()]); await a.sync(); await b.sync()
  assert.deepEqual(await a.ids(), ['r0', 'r1', 'r2'])
  assert.deepEqual(await b.ids(), ['r0', 'r1', 'r2'])
})

test('modification : la plus récente arrive chez l’autre', async () => {
  const { a, b } = pair()
  await a.db.recipes.add(recipe('r1')); await a.sync(); await b.sync()
  await b.db.recipes.update('r1', { title: 'Nouveau' }); await b.sync(); await a.sync()
  assert.equal((await a.db.recipes.get('r1')).title, 'Nouveau')
})

test('suppression propagée, notes comprises, sans retour', async () => {
  const { a, b } = pair()
  await a.db.recipes.add(recipe('r1'))
  await a.db.notes.add({ id: 'n1', recipeId: 'r1', stepId: null, author: 'A', text: 't', createdAt: 1 })
  await a.sync(); await b.sync()
  await deleteRecipe('r1', b.db); await b.sync(); await a.sync(); await b.sync()
  assert.deepEqual([await a.ids(), await b.ids(), await a.db.notes.count()], [[], [], 0])
})

test('rien de nouveau : une seule lecture, aucun enregistrement', async () => {
  const { a } = pair()
  await a.db.recipes.add(recipe('r1')); await a.sync()
  a.net.calls.length = 0
  await a.sync()
  assert.deepEqual(a.net.calls, ['read'])
})

test('réponse perdue après enregistrement : le nouvel essai ne duplique rien', async () => {
  const { a, b } = pair()
  a.net.losesReplyOf = 'write'
  await a.db.recipes.add(recipe('r1')); await a.sync()
  assert.equal(a.engine.state().status, 'unreachable')
  assert.equal(a.engine.state().pending, true)
  await b.sync(); await b.db.recipes.update('r1', { title: 'Vu par B' }); await b.sync()
  await a.sync(); await b.sync()
  assert.equal(await b.db.recipes.count(), 1)
  assert.equal((await a.db.recipes.get('r1')).title, 'Vu par B')
  assert.equal(a.engine.state().pending, false)
})

test('page d’erreur Google : état error, modification en attente, données lisibles', async () => {
  const { a } = pair()
  a.net.broken = true
  await a.db.recipes.add(recipe('r1')); await a.sync()
  assert.equal(a.engine.state().status, 'error')
  assert.match(a.engine.state().message, /Réessaie/)
  assert.equal(a.engine.state().pending, true)
  assert.deepEqual(await a.ids(), ['r1'])
  a.net.broken = false; await a.sync()
  assert.equal(a.engine.state().status, 'ok')
})

test('code changé : état refused, données gardées', async () => {
  const { a } = pair()
  await a.db.recipes.add(recipe('r1')); await a.sync()
  a.net.code = 'ancien'; await a.sync()
  assert.equal(a.engine.state().status, 'refused')
  assert.deepEqual(await a.ids(), ['r1'])
})

test('base abîmée dans le Drive : rien n’est écrasé, ni ici ni là-bas', async () => {
  const { a, store } = pair()
  await a.db.recipes.add(recipe('r1'))
  const damaged = '{"app":"recettes","version":1,"tables":{"recipes":3},"deleted":{}}'
  store.write(damaged); await a.sync()
  assert.equal(a.engine.state().status, 'error')
  assert.equal(store.read(), damaged)
  assert.deepEqual(await a.ids(), ['r1'])
})

test('sans invitation : tout reste sur l’appareil', async () => {
  const { a, store } = pair()
  a.net.unlinked = true
  await a.db.recipes.add(recipe('r1')); await a.sync()
  assert.equal(a.engine.state().status, 'local')
  assert.equal(store.read(), null)
})

const bytes = new Uint8Array([255, 216, 0, 7]).buffer

test('photo hors ligne : envoyée au retour, lisible chez l’autre puis hors ligne', async () => {
  const { a, b, store } = pair()
  a.net.offline = true
  const id = await storePhoto(bytes, a.db)
  await a.db.recipes.add(recipe('r1', { photos: [id] })); await a.sync()
  assert.equal(store.adds, 0)
  a.net.offline = false; await a.sync(); await b.sync()
  assert.equal(store.adds, 1)
  assert.deepEqual(new Uint8Array(await loadPhoto(id, b.db, b.callScript)), new Uint8Array(bytes))
  b.net.offline = true
  assert.ok(await loadPhoto(id, b.db, b.callScript), 'gardée sur l’appareil')
  await a.sync()
  assert.equal(store.adds, 1, 'envoyée une seule fois')
})

test('photo en échec : la recette est quand même synchronisée, la photo réessayée', async () => {
  const { a, b, store } = pair()
  a.net.refuses = 'photoAdd'
  await a.db.recipes.add(recipe('r1', { photos: [await storePhoto(bytes, a.db)] })); await a.sync(); await b.sync()
  assert.deepEqual(await b.ids(), ['r1'])
  assert.equal(a.engine.state().pending, true, 'il reste une photo à envoyer')
  a.net.refuses = null; await a.sync()
  assert.equal(store.adds, 1)
  assert.equal(a.engine.state().pending, false)
})

test('photo d’étape envoyée aussi, photo que rien ne cite gardée sur place', async () => {
  const { a, store } = pair()
  await storePhoto(bytes, a.db)
  await a.db.recipes.add(recipe('r1', { steps: [{ id: 's', text: '', minutes: null, uses: [], photos: [await storePhoto(bytes, a.db)] }] }))
  await a.sync()
  assert.equal(store.adds, 1)
})

test('photo à la corbeille seulement si plus aucune recette ne la cite, après synchronisation réussie', async () => {
  const { a, store } = pair()
  const id = await storePhoto(bytes, a.db)
  await a.db.recipes.bulkAdd([recipe('r1', { photos: [id] }), recipe('r2', { photos: [id] })]); await a.sync()
  await deleteRecipe('r1', a.db); await a.sync()
  assert.deepEqual(store.trashed, [])
  a.net.offline = true; await deleteRecipe('r2', a.db); await a.sync()
  assert.deepEqual(store.trashed, [])
  a.net.offline = false; await a.sync()
  assert.deepEqual(store.trashed, [id])
  assert.equal(await a.db.photos.count(), 0)
})

test('une synchronisation sans nouveauté ne relit aucune photo, et retire les copies devenues inutiles', async () => {
  const { a, b } = pair(), id = await storePhoto(bytes, a.db)
  await a.db.recipes.add(recipe('r1', { photos: [id] })); await a.sync(); await b.sync()
  await b.db.photos.bulkAdd([{ id, data: bytes, queued: 0 }, { id: 'inutile', data: bytes, queued: 0 }]); await b.sync()
  assert.deepEqual(await b.db.photos.toCollection().primaryKeys(), [id])
  let read = 0
  const restore = [IDBIndex, IDBObjectStore].flatMap(({ prototype }) => ['get', 'getAll', 'openCursor'].map(name => {
    const real = prototype[name]
    prototype[name] = function (...args) { if ((this.objectStore ?? this).name === 'photos') read++; return real.apply(this, args) }
    return () => { prototype[name] = real }
  }))
  try { await b.sync() } finally { restore.forEach(undo => undo()) }
  assert.equal(b.engine.state().status, 'ok')
  assert.equal(read, 0)
})

test('rejoindre en repartant de la base : l’appareil est vidé, la base est intacte', async () => {
  const { a, b, store } = pair()
  await a.db.recipes.add(recipe('commune')); await a.sync()
  await b.db.recipes.add(recipe('locale'))
  await b.engine.prepareJoin('replace'); await b.sync()
  assert.deepEqual(await b.ids(), ['commune'])
  assert.equal(await b.db.categories.count(), 8)
  assert.deepEqual(JSON.parse(store.read()).tables.recipes.map(r => r.id), ['commune'])
})

test('rejoindre en ajoutant ses recettes : tout est réuni, photos comprises', async () => {
  const { a, store } = pair()
  const id = await storePhoto(bytes, a.db)
  await a.db.recipes.add(recipe('r1', { photos: [id] })); await a.sync()
  const other = memoryStore(), moved = device(other)
  await moved.db.recipes.add(recipe('r1', { photos: [id] })); await moved.db.photos.add({ id, data: bytes, queued: 0 })
  await moved.engine.prepareJoin('merge'); await moved.sync()
  assert.deepEqual([store.adds, other.adds], [1, 1])
})

test('une modification faite pendant l’échange part juste après', async () => {
  const { a, store } = pair()
  await a.db.recipes.add(recipe('r1'))
  const write = store.write.bind(store)
  let during
  store.write = text => { during ??= a.db.recipes.add(recipe('r2')); return write(text) }
  const first = a.sync()
  while (!during) await new Promise(done => setTimeout(done))
  await during
  await Promise.all([first, a.sync()])
  assert.equal(a.engine.state().pending, false)
  assert.deepEqual(JSON.parse(store.read()).tables.recipes.map(r => r.id), ['r1', 'r2'])
})

test('script injoignable : « hors ligne » seulement si le téléphone l’est', async t => {
  const { a } = pair()
  a.net.offline = true
  await a.sync()
  assert.equal(a.engine.state().status, 'unreachable')
  assert.match(a.engine.state().message, /injoignable/)
  Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true })
  t.after(() => { delete globalThis.navigator.onLine })
  await a.sync()
  assert.equal(a.engine.state().status, 'offline')
})

test('modifier une recette pendant que l’autre y ajoute une photo : rien n’est perdu', async () => {
  const { a, b, store } = pair()
  await a.db.recipes.add(recipe('r1', { title: 'Tare', cook: 10 })); await a.sync(); await b.sync()
  const opened = await a.db.recipes.get('r1')
  const id = await storePhoto(bytes, b.db)
  await b.db.recipes.update('r1', { photos: [id], cook: 35 }); await b.sync(); await a.sync()
  assert.deepEqual((await saveEdit(opened, { ...opened, title: 'Tarte' }, null, a.db)).conflicts, [])
  await a.sync(); await b.sync()
  const seen = await b.db.recipes.get('r1')
  assert.deepEqual([seen.title, seen.cook, seen.photos, store.trashed], ['Tarte', 35, [id], []])
})

// ---------- Corbeille ----------

const DAY = 86_400_000
const shown = async d => { const { recipes, bin } = await readLibrary(d.db); return [recipes.map(r => r.id), bin.map(r => r.id)] }
const note = { id: 'n1', recipeId: 'r1', stepId: null, author: 'A', text: 't', createdAt: 1 }

test('corbeille : partagée, puis restaurée chez tous avec ses notes et ses photos', async () => {
  const { a, b, store } = pair()
  const id = await storePhoto(bytes, a.db)
  await a.db.recipes.add(recipe('r1', { photos: [id] })); await a.db.notes.add(note); await a.sync(); await b.sync()
  await trashRecipe('r1', b.db); await b.sync(); await a.sync()
  assert.deepEqual([await shown(a), await shown(b), store.trashed], [[[], ['r1']], [[], ['r1']], []])
  await restoreRecipe('r1', a.db); await a.sync(); await b.sync()
  assert.deepEqual([await shown(b), await b.db.notes.count(), store.trashed], [[['r1'], []], 1, []])
  assert.equal('deletedAt' in await b.db.recipes.get('r1'), false)
})

test('corbeille : effacée partout après le délai, photos comprises, pas avant', async () => {
  const { a, b, store } = pair()
  const id = await storePhoto(bytes, a.db)
  await a.db.recipes.bulkAdd([recipe('r1', { photos: [id], deletedAt: Date.now() - (KEPT_DAYS + 1) * DAY }), recipe('r2', { deletedAt: Date.now() - (KEPT_DAYS - 1) * DAY })])
  await a.db.notes.add(note)
  await a.sync(); await a.sync(); await b.sync()
  assert.deepEqual([await a.ids(), await b.ids(), await b.db.notes.count(), store.trashed], [['r2'], ['r2'], 0, [id]])
})

test('corbeille : un appareil longtemps éteint n’efface pas une recette restaurée entre-temps', async () => {
  const { a, b } = pair()
  const old = Date.now() - (KEPT_DAYS + 10) * DAY
  await a.db.recipes.add(recipe('r1', { deletedAt: Date.now() })); await a.sync(); await b.sync()
  await restoreRecipe('r1', a.db); await a.sync()
  // B s'est arrêté juste après la suppression, il y a longtemps.
  await b.db.recipes.toCollection().modify(r => { r.deletedAt = old })
  const late = await b.db.recipes.get('r1'), now = await a.db.recipes.get('r1')
  await a.db.recipes.update('r1', { updatedAt: Math.max(late.updatedAt, now.updatedAt) + 1 }); await a.sync()
  b.net.offline = true; await b.sync()
  assert.deepEqual(await b.ids(), ['r1'])
  b.net.offline = false; await b.sync(); await a.sync()
  assert.deepEqual([await shown(a), await shown(b)], [[['r1'], []], [['r1'], []]])
})

test('corbeille : un appareil jamais relié l’efface aussi après le délai', async () => {
  const { a } = pair()
  a.net.unlinked = true
  await a.db.recipes.bulkAdd([recipe('r1', { deletedAt: 1 }), recipe('r2')]); await a.sync()
  assert.deepEqual(await a.ids(), ['r2'])
})

const list = async d => (await readShopping(d.db)).map(i => [i.name, i.checked])
const idOf = async (d, name) => (await readShopping(d.db)).find(i => i.name === name).id

test('courses : réunies au premier échange, puis chaque coche est gardée', async () => {
  const { a, b, store } = pair()
  await addManualShoppingItem('lait', a.db); await addManualShoppingItem('pain', b.db)
  await a.sync(); await b.sync(); await a.sync()
  assert.equal((await list(a)).length, 2)
  assert.equal(JSON.parse(store.read()).version, 2)
  await toggleShoppingItem(await idOf(a, 'lait'), a.db)
  await toggleShoppingItem(await idOf(b, 'pain'), b.db)
  await a.sync(); await b.sync(); await a.sync()
  for (const d of [a, b]) assert.deepEqual((await list(d)).map(x => x[1]), [true, true])
})

test('courses : un article retiré ne revient pas d’un appareil hors ligne', async () => {
  const { a, b } = pair()
  await addManualShoppingItem('lait', a.db); await a.sync(); await b.sync()
  assert.equal((await list(b)).length, 1)
  b.net.offline = true
  await removeShoppingItem(await idOf(a, 'lait'), a.db); await a.sync(); await b.sync()
  b.net.offline = false; await b.sync(); await a.sync()
  assert.deepEqual([await list(a), await list(b)], [[], []])
})

test('courses : « repartir de la base » garde la liste de l’appareil', async () => {
  const { a, b } = pair()
  await addManualShoppingItem('lait', a.db); await a.sync()
  await addManualShoppingItem('pain', b.db)
  await b.engine.prepareJoin('replace'); await b.sync()
  assert.equal((await list(b)).length, 2)
})

/** « lait » acheté, et vu comme tel par les deux appareils. */
async function bought() {
  const both = pair(), { a, b } = both
  await addManualShoppingItem('lait', a.db)
  await toggleShoppingItem(await idOf(a, 'lait'), a.db)
  await a.sync(); await b.sync()
  return both
}

test('courses : un article redemandé survit à « retirer les cochés » fait ailleurs au même moment', async () => {
  const { a, b } = await bought()
  await addManualShoppingItem('lait', a.db)
  await clearCheckedShopping(b.db)
  await a.sync(); await b.sync(); await a.sync()
  assert.deepEqual([await list(a), await list(b)], [[['lait', false]], [['lait', false]]])
})

test('courses : un retrait des cochés envoyé tard n’efface pas ce qui a été redemandé entre-temps', async () => {
  const { a, b } = await bought()
  await clearCheckedShopping(b.db)
  await addManualShoppingItem('lait', a.db); await a.sync()
  await new Promise(r => setTimeout(r, 5))
  await b.sync(); await a.sync()
  assert.deepEqual([await list(a), await list(b)], [[['lait', false]], [['lait', false]]])
})

test('courses : un article décoché hors ligne survit au nettoyage fait ailleurs', async () => {
  const { a, b } = await bought()
  await a.db.shopping.toCollection().modify({ alexa: 'envoi', arrived: true })
  await a.sync(); await b.sync()
  // B en a de nouveau besoin ; A, qui ne le sait pas, fait le ménage plus tard.
  await toggleShoppingItem(await idOf(b, 'lait'), b.db)
  await new Promise(r => setTimeout(r, 5))
  await dropSentShopping(a.db, Date.now() + 4 * 86_400_000)
  await a.sync(); await b.sync(); await a.sync()
  assert.deepEqual([await list(a), await list(b)], [[['lait', false]], [['lait', false]]])
})

test('menus et réserves hors ligne fusionnent par créneau et produit', async () => {
  const {a,b} = pair()
  const slot = '2027-01-02T12:00'
  await a.db.family.put({id:slot,meal:{id:'r',servings:2}})
  await b.db.family.put({id:'s',stock:{id:'s',name:'riz',qty:200,unit:'g',expiry:'',place:'Placard'}})
  await a.sync(); await b.sync(); await a.sync()
  assert.equal(await a.db.family.count(),2)
  assert.equal((await b.db.family.get(slot)).meal.servings,2)
  await a.db.family.delete(slot); await a.sync(); await b.sync()
  assert.equal(await b.db.family.count(),1)
})

test('un signalement devient une correction partagée puis supprimée',async()=>{
  const {a,b}=pair()
  const id='voix/oignon', term='oignon'
  await a.db.family.put({id,voice:{term,reading:''}})
  await a.sync(); await b.sync()
  assert.equal((await b.db.family.get(id)).voice.reading,'')
  await b.db.family.put({id,voice:{term,reading:'o-gnon'}})
  await b.sync(); await a.sync()
  assert.equal((await a.db.family.get(id)).voice.reading,'o-gnon')
  await a.db.family.delete(id)
  await a.sync(); await b.sync()
  assert.equal(await b.db.family.get(id),undefined)
})
