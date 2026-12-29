import test from 'node:test'
import assert from 'node:assert/strict'
import { loadScript, memoryList, memoryStore } from './helpers/script.mjs'

const handle = loadScript()
const base = JSON.stringify({ app: 'recettes', version: 1, tables: {}, deleted: {} })
const call = (req, store = memoryStore()) => handle({ code: 'bon', ...req }, { code: 'bon', store, lock: f => f() })

test('mauvais code : refus, sans rien lire ni écrire', () => {
  const store = memoryStore()
  for (const code of ['faux', '', undefined]) assert.equal(call({ code, action: 'write', base: '', data: base }, store).error, 'code')
  assert.equal(store.read(), null)
})

test('un script sans code installé refuse tout', () => {
  for (const code of ['', undefined, null]) {
    assert.equal(handle({ code, action: 'hello' }, { code, store: memoryStore(), lock: f => f() }).error, 'code')
  }
})

test('une demande vide ou mal formée est refusée', () => {
  for (const req of [null, 'x', 3, []]) assert.equal(handle(req, { code: 'bon', store: memoryStore(), lock: f => f() }).error, 'code')
})

test('hello répond la version', () => assert.deepEqual(call({ action: 'hello' }), { ok: true, version: 2 }))

test('une base absente se lit comme vide', () =>
  assert.deepEqual(call({ action: 'read' }), { ok: true, version: 2, rev: '', data: null }))

test('révision dépassée : conflit, base intacte', () => {
  const store = memoryStore()
  const { rev } = call({ action: 'write', base: '', data: base }, store)
  assert.equal(call({ action: 'write', base: '', data: base.replace('{}', '{"x":1}') }, store).error, 'conflict')
  assert.equal(store.read(), base)
  assert.deepEqual(call({ action: 'read', rev }, store), { ok: true, version: 2, rev, same: true })
  assert.equal(call({ action: 'read', rev: 'ancienne' }, store).data, base)
})

test('la comparaison et l’écriture se font sous le même verrou', () => {
  const store = memoryStore()
  // Un autre appareil écrit juste avant que le verrou soit obtenu.
  const lock = f => { store.write(base); return f() }
  assert.equal(handle({ code: 'bon', action: 'write', base: '', data: base }, { code: 'bon', store, lock }).error, 'conflict')
})

test('un contenu qui n’est pas une base Recettes est refusé', () => {
  const store = memoryStore()
  for (const data of [undefined, '', '{', '[]', 'null', '{"app":"manger"}']) {
    assert.equal(call({ action: 'write', base: '', data }, store).error, 'invalid')
  }
  assert.equal(store.read(), null)
})

test('renvoyer la même photo ne la duplique pas', () => {
  const store = memoryStore(), id = 'a1b2c3d4-0000'
  for (let i = 0; i < 2; i++) assert.equal(call({ action: 'photoAdd', id, data: 'QQ==' }, store).ok, true)
  assert.equal(store.adds, 1)
  assert.equal(call({ action: 'photoGet', id }, store).data, 'QQ==')
})

test('photo absente : missing à la lecture, sans erreur à la suppression', () => {
  assert.equal(call({ action: 'photoGet', id: 'a1b2c3d4-0000' }).error, 'missing')
  assert.equal(call({ action: 'photoTrash', id: 'a1b2c3d4-0000' }).ok, true)
})

test('photo vide ou identifiant suspect : refusé', () => {
  for (const id of ['../secret', 'court', '', undefined, 'A1B2C3D4-0000']) assert.equal(call({ action: 'photoGet', id }).error, 'invalid')
  assert.equal(call({ action: 'photoAdd', id: 'a1b2c3d4-0000', data: '' }).error, 'invalid')
})

test('action inconnue refusée', () => {
  for (const action of ['purge', undefined, 'constructor', '__proto__']) assert.equal(call({ action }).error, 'invalid')
})

const farine = { id: 'aaaaaaaa-0001', text: 'farine (200 g)' }, lait = { id: 'aaaaaaaa-0002', text: 'lait (1 l)' }
function home() {
  const list = memoryList(), env = { code: 'bon', homeCode: 'maison', store: memoryStore(), list, lock: f => f() }
  return { list, env, family: req => handle({ code: 'bon', ...req }, env), house: req => handle({ code: 'maison', ...req }, env) }
}

test('Alexa : les articles déposés sont pris dans l’ordre, une seule fois', () => {
  const { family, house } = home()
  assert.equal(family({ action: 'listAdd', items: [farine, lait] }).ok, true)
  assert.deepEqual(family({ action: 'listState', ids: [farine.id, lait.id] }).waiting, [farine.id, lait.id])
  assert.deepEqual(house({ action: 'listTake' }).articles, [{ id: farine.id, nom: farine.text }, { id: lait.id, nom: lait.text }])
  // Tant que Home Assistant n'a pas confirmé, l'article reste à prendre.
  assert.equal(house({ action: 'listTake' }).articles.length, 2)
  assert.equal(house({ action: 'listDone', ids: [farine.id] }).ok, true)
  assert.deepEqual(house({ action: 'listTake' }).articles.map(a => a.id), [lait.id])
  assert.deepEqual(family({ action: 'listState', ids: [farine.id, lait.id] }).waiting, [lait.id])
  // La réponse s'était perdue : l'app renvoie, l'article déjà pris ne revient pas.
  family({ action: 'listAdd', items: [farine] })
  assert.deepEqual(house({ action: 'listTake' }).articles.map(a => a.id), [lait.id])
})

test('Alexa : le code de la maison n’ouvre que la liste', () => {
  const { env, house } = home()
  env.store.write(base)
  for (const action of ['hello', 'read', 'write', 'photoAdd', 'photoGet', 'photoTrash', 'listAdd', 'listState', undefined]) {
    assert.deepEqual(house({ action, base: 'r1', data: base, id: 'a1b2c3d4-0000', items: [farine], ids: [] }), { ok: false, version: 2, error: 'invalid' })
  }
  for (const homeCode of ['', null, undefined]) assert.equal(handle({ code: homeCode, action: 'listTake' }, { ...env, homeCode }).error, 'code')
})

test('Alexa : dépôt refusé si la maison n’est pas reliée ou si l’article est mal formé', () => {
  const { env, family } = home()
  assert.equal(handle({ code: 'bon', action: 'listAdd', items: [farine] }, { ...env, homeCode: null }).error, 'home')
  for (const items of [undefined, [], 'x', [null], [{ id: 'court', text: 'a' }], [{ ...farine, text: ' ' }], [{ ...farine, text: 'a'.repeat(201) }]]) {
    assert.equal(family({ action: 'listAdd', items }).error, 'invalid')
  }
  assert.equal(family({ action: 'listState', ids: 'x' }).error, 'invalid')
})

test('Alexa : la trace d’un article pris s’efface après un mois', () => {
  const { list, family } = home()
  list.put({ 'bbbbbbbb-0001': { taken: Date.now() - 31 * 86_400_000 }, 'bbbbbbbb-0002': { taken: Date.now() } })
  family({ action: 'listAdd', items: [farine] })
  assert.deepEqual(Object.keys(list.all()).sort(), [farine.id, 'bbbbbbbb-0002'])
})
