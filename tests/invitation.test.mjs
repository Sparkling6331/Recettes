import test from 'node:test'
import assert from 'node:assert/strict'
import { isScriptUrl, makeInvitation, parseInvitation } from '../src/sync/invitation.ts'

const link = { url: 'https://script.google.com/macros/s/AKfy-c_x/exec', code: 'abc' }

test('une invitation survit à un message autour', () =>
  assert.deepEqual(parseInvitation(`Voilà le code :\n${makeInvitation(link)}\nBises`), link))

test('une invitation vers un autre site est refusée', () => {
  for (const url of ['https://exemple.com/exec', 'http://script.google.com/macros/s/A/exec', 'https://script.google.com.exemple.com/macros/s/A/exec', 'https://exemple.com/?https://script.google.com/macros/s/A/exec']) {
    assert.equal(parseInvitation(makeInvitation({ url, code: 'abc' })), null, url)
  }
})

test('texte quelconque ou tronqué : null', () => {
  for (const t of ['', 'bonjour', 'RECETTES-', 'RECETTES-abc', makeInvitation(link).slice(0, -8), makeInvitation({ url: link.url, code: '' })]) {
    assert.equal(parseInvitation(t), null, t)
  }
})

test('l’adresse de test du script (/dev) est refusée', () => {
  assert.equal(isScriptUrl(link.url), true)
  assert.equal(isScriptUrl(link.url.replace('/exec', '/dev')), false)
})
