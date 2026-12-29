import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.ts'
import { alexaStatus, alexaText, flushAlexa, forgetAlexa, queueForAlexa, readOutbox } from '../src/alexa.ts'
import { addManualShoppingItem, readShopping, toggleShoppingItem } from '../src/shopping.ts'
import { ApiError } from '../src/sync/api.ts'
import { loadScript, memoryList, memoryStore } from './helpers/script.mjs'

let n = 0
/** Une liste de courses reliée au vrai code du script. `net.cut` : pas de réseau ; `net.lose` : la réponse se perd. */
async function kitchen(...lines) {
  const db = openDb(`alexa-${++n}`), handle = loadScript(), net = { calls: 0 }
  const env = { code: 'bon', homeCode: 'maison', store: memoryStore(), list: memoryList(), lock: f => f() }
  const ask = req => handle(req, env)
  const call = async (action, fields) => {
    net.calls++
    if (net.cut) throw new ApiError('unreachable')
    const answer = ask({ ...fields, code: 'bon', action })
    if (net.lose) throw new ApiError('unreachable')
    if (!answer.ok) throw new ApiError(answer.error)
    return answer
  }
  for (const line of lines) await addManualShoppingItem(line, db)
  return { db, env, net, flush: () => flushAlexa(call, db), take: () => ask({ code: 'maison', action: 'listTake' }).articles, done: ids => ask({ code: 'maison', action: 'listDone', ids }) }
}

test('les articles non cochés partent, sont cochés, puis confirmés', async () => {
  const { db, net, flush, take, done } = await kitchen('200 g de farine', '2 oignons', 'Pain', 'Sel')
  await toggleShoppingItem((await readShopping(db))[3].id, db)
  assert.equal(await queueForAlexa(db), 3)
  assert.ok((await readShopping(db)).every(i => i.checked))
  await flush()
  const taken = take()
  assert.deepEqual(taken.map(a => a.nom), ['farine (200 g)', 'oignons (2)', 'Pain'])
  await flush()
  assert.equal((await readOutbox(db)).items.length, 3)
  done(taken.map(a => a.id))
  await flush()
  assert.deepEqual(await readOutbox(db), { items: [], problem: null })
  const { calls } = net
  await flush()
  assert.equal(net.calls, calls, 'rien en attente : aucune demande')
})

test('sans réseau : rien n’est perdu, et tout repart au prochain essai', async () => {
  const { db, net, flush, take } = await kitchen('Pain')
  net.cut = true
  await queueForAlexa(db)
  await flush()
  const stuck = await readOutbox(db)
  assert.equal(stuck.items[0].sentAt, null)
  assert.equal(stuck.problem, 'Le script Google est injoignable.')
  net.cut = false
  await flush()
  assert.deepEqual(take().map(a => a.nom), ['Pain'])
  assert.equal((await readOutbox(db)).problem, null)
})

test('réponse perdue après l’envoi : l’article n’arrive pas deux fois', async () => {
  const { db, net, flush, take, done } = await kitchen('Pain')
  await queueForAlexa(db)
  net.lose = true
  await flush()
  done(take().map(a => a.id))
  net.lose = false
  await flush()
  assert.deepEqual(take(), [])
  await flush()
  assert.equal((await readOutbox(db)).items.length, 0)
})

test('après l’envoi, seul le nouveau besoin repart', async () => {
  const { db, flush, take } = await kitchen('200 g de farine')
  await queueForAlexa(db)
  await addManualShoppingItem('50 g de farine', db)
  const [flour] = await readShopping(db)
  assert.deepEqual([flour.checked, flour.qty, flour.alexa], [false, 50, undefined])
  assert.equal(await queueForAlexa(db), 1)
  await flush()
  assert.deepEqual(take().map(a => a.nom), ['farine (200 g)', 'farine (50 g)'])
})

test('script trop ancien ou maison non reliée : le message le dit', async () => {
  const { db, env, flush } = await kitchen('Pain')
  await queueForAlexa(db)
  env.homeCode = null
  await flush()
  assert.match((await readOutbox(db)).problem, /Home Assistant n’est pas encore relié/)
  await flushAlexa(async () => { throw new ApiError('invalid') }, db)
  assert.match((await readOutbox(db)).problem, /doit être mis à jour/)
  assert.equal((await readOutbox(db)).items.length, 1)
})

test('quitter la base : ce qui n’est pas arrivé redevient à acheter', async () => {
  const { db, flush, take, done } = await kitchen('Pain', 'Sel')
  await queueForAlexa(db)
  await flush()
  done([take()[0].id])
  await flush()
  await forgetAlexa(db)
  assert.deepEqual((await readShopping(db)).map(i => i.checked), [true, false])
  assert.equal((await readOutbox(db)).items.length, 0)
})

test('un nom très long reste accepté par le script, quantité comprise', () => {
  const text = alexaText({ name: 'a'.repeat(300), plural: '', qty: 200, unit: 'g' })
  assert.equal(text.length, 200)
  assert.ok(text.endsWith('a (200 g)'))
})

test('un autre téléphone ne dit « Dans Alexa » que si l’article y est arrivé', async () => {
  const { db, flush, take, done } = await kitchen('Pain')
  const elsewhere = async () => alexaStatus((await readShopping(db))[0], new Set())
  const here = async () => alexaStatus((await readShopping(db))[0], new Set((await readOutbox(db)).items.map(i => i.id)))
  assert.equal(await here(), null)
  await queueForAlexa(db)
  await flush()
  assert.deepEqual([await here(), await elsewhere()], ['En attente d’Alexa', 'Envoi à Alexa demandé'])
  done(take().map(a => a.id))
  await flush()
  assert.deepEqual([await here(), await elsewhere()], ['Dans Alexa', 'Dans Alexa'])
  await toggleShoppingItem((await readShopping(db))[0].id, db)
  assert.equal(await elsewhere(), null)
})
