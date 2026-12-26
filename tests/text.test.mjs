import test from 'node:test'
import assert from 'node:assert/strict'
import { unbroken } from '../src/text.ts'

test('pas de coupure entre un nombre et son unité, ni avant une ponctuation double', () => {
  assert.equal(unbroken('Laisse tiédir vers 30 °C.'), 'Laisse tiédir vers 30\u00a0°C.')
  assert.equal(unbroken('2 c. à s. d’huile'), '2\u00a0c.\u00a0à\u00a0s. d’huile')
  assert.equal(unbroken('1 ½ sachet'), '1\u00a0½\u00a0sachet')
  assert.equal(unbroken('« Desserts » : non !'), '«\u00a0Desserts\u00a0»\u00a0: non\u00a0!')
})
