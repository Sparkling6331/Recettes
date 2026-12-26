import test from 'node:test'
import assert from 'node:assert/strict'
import { loadScript, memoryStore } from './helpers/script.mjs'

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

test('hello répond la version', () => assert.deepEqual(call({ action: 'hello' }), { ok: true, version: 1 }))

test('une base absente se lit comme vide', () =>
  assert.deepEqual(call({ action: 'read' }), { ok: true, version: 1, rev: '', data: null }))

test('révision dépassée : conflit, base intacte', () => {
  const store = memoryStore()
  const { rev } = call({ action: 'write', base: '', data: base }, store)
  assert.equal(call({ action: 'write', base: '', data: base.replace('{}', '{"x":1}') }, store).error, 'conflict')
  assert.equal(store.read(), base)
  assert.deepEqual(call({ action: 'read', rev }, store), { ok: true, version: 1, rev, same: true })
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
