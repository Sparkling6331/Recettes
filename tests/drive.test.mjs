// Exécute la partie Google de Code.gs contre un faux Drive : les adresses, corps et réponses suivent l'API Drive v3.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import vm from 'node:vm'

function google() {
  const files = new Map(), props = new Map(), logs = []
  let n = 0
  const show = f => ({ id: f.id, trashed: f.trashed, headRevisionId: f.rev })
  const reply = (status, body) => ({
    getResponseCode: () => status,
    getContentText: () => Buffer.isBuffer(body) ? body.toString('utf8') : JSON.stringify(body),
    getContent: () => body,
  })
  const add = (meta, content) => {
    for (const p of meta.parents ?? []) assert.ok(files.has(p), 'dossier parent inconnu')
    const f = { id: `f${++n}`, name: meta.name, type: meta.mimeType, parents: meta.parents ?? [], content, rev: `v${++n}`, trashed: false }
    files.set(f.id, f)
    return f
  }
  function fetch(url, { method, headers, contentType, payload }) {
    assert.equal(headers.Authorization, 'Bearer jeton')
    const u = new URL(url), id = u.pathname.match(/files\/(.+)$/)?.[1], upload = u.pathname.startsWith('/upload/')
    if (id && !files.has(id)) return reply(404, { error: {} })
    if (method === 'get' && !id) {
      const [, name, parent] = u.searchParams.get('q').match(/^name = '(.+)' and '(.+)' in parents and trashed = false$/)
      return reply(200, { files: [...files.values()].filter(f => f.name === name && f.parents.includes(parent) && !f.trashed).map(show) })
    }
    if (method === 'get') return u.searchParams.get('alt') === 'media' ? reply(200, files.get(id).content) : reply(200, show(files.get(id)))
    if (method === 'post' && upload) {
      const boundary = contentType.match(/boundary=(.+)$/)[1]
      const parts = payload.split(`--${boundary}`).slice(1, -1).map(p => p.trim().split('\r\n\r\n'))
      assert.equal(parts.length, 2)
      assert.match(parts[1][0], /Content-Transfer-Encoding: base64/)
      return reply(200, show(add(JSON.parse(parts[0][1]), Buffer.from(parts[1][1], 'base64'))))
    }
    if (method === 'post') return reply(200, show(add(JSON.parse(payload))))
    if (method === 'patch' && upload) { const f = files.get(id); f.content = Buffer.from(payload); f.rev = `v${++n}`; return reply(200, show(f)) }
    if (method === 'patch') { Object.assign(files.get(id), JSON.parse(payload)); return reply(200, show(files.get(id))) }
    throw new Error(`appel imprévu : ${method} ${url}`)
  }
  const context = vm.createContext({
    UrlFetchApp: { fetch },
    ScriptApp: { getOAuthToken: () => 'jeton' },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), getProperties: () => Object.fromEntries(props), setProperties: all => { for (const k in all) props.set(k, all[k]) }, deleteProperty: k => props.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: randomUUID, Charset: { UTF_8: 'utf8' },
      base64Encode: data => Buffer.from(data).toString('base64'),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ text, setMimeType() { return this } }) },
    console: { log: t => logs.push(t), error: t => logs.push(String(t)) },
  })
  vm.runInContext(readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), context)
  const post = req => JSON.parse(context.doPost({ postData: { contents: JSON.stringify({ code: props.get('CODE'), ...req }) } }).text)
  return { context, files, props, logs, post }
}
const data = '{"app":"recettes","version":1,"tables":{"recipes":[{"title":"Crème brûlée à l’œuf"}]},"deleted":{}}'

test('installer crée les dossiers et un code long, une seule fois', () => {
  const g = google()
  g.context.installer(); g.context.installer()
  assert.deepEqual([...g.files.values()].map(f => f.name), ['Recettes', 'photos'])
  assert.match(g.props.get('CODE'), /^[0-9a-f]{64}$/)
  assert.ok(g.logs[0].includes(g.props.get('CODE')))
  assert.equal(g.logs[0], g.logs[1])
})

test('la base est créée, relue avec ses accents, puis remplacée dans le même fichier', () => {
  const g = google(); g.context.installer()
  const first = g.post({ action: 'write', base: '', data })
  assert.equal(first.ok, true)
  assert.deepEqual(g.post({ action: 'read' }), { ok: true, version: 2, rev: first.rev, data })
  const second = g.post({ action: 'write', base: first.rev, data: data.replace('Crème', 'Pâte') })
  assert.notEqual(second.rev, first.rev)
  assert.match(g.post({ action: 'read' }).data, /Pâte brûlée/)
  assert.equal([...g.files.values()].filter(f => f.name === 'recettes-data.json').length, 1)
})

test('photo : aller-retour exact, sans doublon, puis corbeille', () => {
  const g = google(); g.context.installer()
  const id = randomUUID(), bytes = Buffer.from([0xff, 0xd8, 0, 1, 2, 255]).toString('base64')
  g.post({ action: 'photoAdd', id, data: bytes }); g.post({ action: 'photoAdd', id, data: bytes })
  assert.equal(g.post({ action: 'photoGet', id }).data, bytes)
  assert.equal([...g.files.values()].filter(f => f.name === `${id}.jpg`).length, 1)
  g.post({ action: 'photoTrash', id })
  assert.equal(g.post({ action: 'photoGet', id }).error, 'missing')
})

test('dossier mis à la corbeille à la main : tout est recréé', () => {
  const g = google(); g.context.installer()
  g.post({ action: 'write', base: '', data })
  for (const f of g.files.values()) f.trashed = true
  assert.deepEqual(g.post({ action: 'read' }), { ok: true, version: 2, rev: '', data: null })
  assert.equal(g.post({ action: 'write', base: '', data }).ok, true)
  assert.equal(g.post({ action: 'read' }).data, data)
})

test('changerCode coupe l’ancien code', () => {
  const g = google(); g.context.installer()
  const old = g.props.get('CODE')
  g.context.changerCode()
  assert.equal(g.post({ code: old, action: 'hello' }).error, 'code')
  assert.equal(g.post({ action: 'hello' }).ok, true)
})

test('une panne ne révèle aucun détail', () => {
  const g = google()
  assert.deepEqual(JSON.parse(g.context.doPost({ postData: { contents: '{' } }).text), { ok: false, version: 2, error: 'failure' })
  assert.equal(JSON.parse(g.context.doPost({}).text).error, 'failure')
})

test('relierMaison donne un code qui ne prend que les articles, et coupe l’ancien', () => {
  const { context, props, logs, post } = google(), item = { id: 'aaaaaaaa-0001', text: 'crème fraîche (20 cl)' }
  context.installer()
  assert.equal(post({ action: 'listAdd', items: [item] }).error, 'home')
  context.relierMaison()
  const code = props.get('CODE_MAISON')
  assert.ok(logs.at(-1).endsWith(code) && code !== props.get('CODE'))
  assert.equal(post({ action: 'listAdd', items: [item] }).ok, true)
  assert.deepEqual(post({ code, action: 'listTake' }).articles, [{ id: item.id, nom: item.text }])
  assert.equal(post({ code, action: 'read' }).error, 'invalid')
  assert.equal(post({ code, action: 'listDone', ids: [item.id] }).ok, true)
  assert.deepEqual(post({ action: 'listState', ids: [item.id] }).waiting, [])
  context.relierMaison()
  assert.equal(post({ code, action: 'listTake' }).error, 'code')
})
