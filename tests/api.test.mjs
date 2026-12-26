import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { call } from '../src/sync/api.ts'
import { testConnection } from '../src/sync/testConnection.ts'
import { loadScript, memoryStore } from './helpers/script.mjs'

const link = { url: 'https://script.google.com/macros/s/A/exec', code: 'tres-secret' }
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const answer = body => { globalThis.fetch = async () => new Response(typeof body === 'string' ? body : JSON.stringify(body)) }
const kindOf = async () => {
  try { await call(link, 'read') } catch (e) {
    assert.ok(!e.message.includes(link.code), 'le code ne fuit pas dans le message')
    return e.kind
  }
  return 'aucune erreur'
}

test('chaque panne a son nom', async () => {
  answer('<!DOCTYPE html><title>Erreur</title>'); assert.equal(await kindOf(), 'failure')
  answer('null'); assert.equal(await kindOf(), 'failure')
  for (const error of ['code', 'conflict', 'invalid', 'missing', 'failure']) {
    answer({ ok: false, version: 1, error }); assert.equal(await kindOf(), error)
  }
  answer({ ok: true, version: 0 }); assert.equal(await kindOf(), 'outdated')
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch') }; assert.equal(await kindOf(), 'unreachable')
  globalThis.fetch = async () => { throw new DOMException('', 'TimeoutError') }; assert.equal(await kindOf(), 'unreachable')
})

test('un script plus récent que l’app reste accepté', async () => {
  answer({ ok: true, version: 2, rev: 'r1' })
  assert.equal((await call(link, 'read')).rev, 'r1')
})

test('le code voyage dans le corps, sans en-tête qui bloquerait l’appel', async () => {
  let seen
  globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response('{"ok":true,"version":1}') }
  await call(link, 'write', { base: 'r1', data: '{}' })
  assert.equal(seen.url, link.url)
  assert.equal(seen.init.headers, undefined)
  assert.deepEqual(JSON.parse(seen.init.body), { base: 'r1', data: '{}', code: link.code, action: 'write' })
})

function connect(store) {
  const handle = loadScript()
  globalThis.fetch = async (_url, init) => new Response(JSON.stringify(
    handle(JSON.parse(init.body), { code: link.code, store, lock: f => f() })))
}

test('le test de connexion passe et ne laisse pas de photo', async () => {
  const store = memoryStore(), steps = []
  connect(store)
  await testConnection(link, s => steps.push(s), async () => 'QQ==')
  assert.equal(steps.length, 6)
  assert.equal(JSON.parse(store.read()).app, 'recettes')
  assert.equal(store.trashed.length, 1)
})

test('le test de connexion ne change pas une base existante', async () => {
  const store = memoryStore(), base = '{"app":"recettes","version":1,"tables":{"recipes":[{"id":"r"}]},"deleted":{}}'
  store.write(base)
  connect(store)
  await testConnection(link, () => {}, async () => 'QQ==')
  assert.equal(store.read(), base)
})

test('une photo relue différente fait échouer le test', async () => {
  const store = memoryStore()
  store.photoGet = () => 'Qg=='
  connect(store)
  await assert.rejects(testConnection(link, () => {}, async () => 'QQ=='), /différente/)
})
