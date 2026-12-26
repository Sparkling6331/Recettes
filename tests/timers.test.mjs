import test from 'node:test'
import assert from 'node:assert/strict'
import { clock, createTimers } from '../src/timers.ts'

const MIN = 60_000
function setup() {
  const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
  const time = { now: 1_000_000 }
  const open = () => createTimers(storage, () => time.now)
  return { time, open, timers: open() }
}

test('après 10 min d’app suspendue, un minuteur de 15 min affiche 5 min', () => {
  const { time, timers } = setup()
  timers.start('r:s1', 15, 'Four')
  time.now += 10 * MIN
  assert.deepEqual(timers.list(), [{ key: 'r:s1', label: 'Four', total: 900, remaining: 300, state: 'running' }])
})
test('un minuteur survit à un rechargement', () => {
  const { time, timers, open } = setup()
  timers.start('r:s1', 15, 'Four')
  time.now += MIN
  assert.equal(open().list()[0].remaining, 14 * 60)
})
test('deux minuteurs tournent ensemble, le plus proche de la fin en premier', () => {
  const { time, timers } = setup()
  timers.start('r:s1', 15, 'A'); timers.start('r:s2', 5, 'B')
  time.now += MIN
  assert.deepEqual(timers.list().map(t => [t.label, t.remaining]), [['B', 240], ['A', 840]])
})
test('pause puis reprise garde le temps restant', () => {
  const { time, timers } = setup()
  timers.start('r:s1', 15, 'A')
  time.now += 5 * MIN; timers.pause('r:s1')
  time.now += 60 * MIN
  assert.deepEqual([timers.list()[0].remaining, timers.list()[0].state], [600, 'paused'])
  timers.resume('r:s1'); time.now += MIN
  assert.deepEqual([timers.list()[0].remaining, timers.list()[0].state], [540, 'running'])
})
test('un minuteur terminé ne sonne qu’une fois, même après un rechargement', () => {
  const { time, timers, open } = setup()
  timers.start('r:s1', 5, 'A')
  assert.deepEqual(timers.ring(), [])
  time.now += 6 * MIN
  assert.equal(timers.list()[0].state, 'done')
  assert.deepEqual(timers.ring().map(t => t.label), ['A'])
  assert.deepEqual(timers.ring(), [])
  assert.deepEqual(open().ring(), [])
  timers.cancel('r:s1')
  assert.deepEqual(timers.list(), [])
})
test('mettre en pause un minuteur déjà fini ne le relance pas', () => {
  const { time, timers } = setup()
  timers.start('r:s1', 5, 'A'); time.now += 6 * MIN
  timers.pause('r:s1'); timers.resume('r:s1')
  assert.equal(timers.list()[0].state, 'done')
})
test('un minuteur fini depuis un jour disparaît sans sonner', () => {
  const { time, timers, open } = setup()
  timers.start('r:s1', 5, 'A'); time.now += 25 * 60 * MIN
  assert.deepEqual(open().ring(), [])
  assert.deepEqual(open().list(), [])
})
test('stockage abîmé : aucun minuteur, pas de panne', () =>
  assert.deepEqual(createTimers({ getItem: () => '{oups', setItem() {} }, Date.now).list(), []))
test('affichage', () => assert.deepEqual([clock(65), clock(600), clock(7265)], ['1:05', '10:00', '2:01:05']))
