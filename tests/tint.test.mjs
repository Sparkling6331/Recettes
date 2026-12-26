import test from 'node:test'
import assert from 'node:assert/strict'
import { tint, TINTS } from '../src/tint.ts'

const light = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4))
  return .2126 * r + .7152 * g + .0722 * b
}
test('chaque couleur a un contraste d’au moins 4,5 avec son texte', () => {
  for (const { bg, ink } of TINTS) {
    const [a, b] = [light(bg), light(ink)].sort((x, y) => y - x)
    assert.ok((a + .05) / (b + .05) >= 4.5, `${bg} : ${((a + .05) / (b + .05)).toFixed(2)}`)
  }
})
test('stable pour une recette, et varié', () => {
  assert.deepEqual(tint('abc'), tint('abc'))
  assert.equal(new Set(Array.from({ length: 200 }, (_, i) => tint(`recette-${i}`).bg)).size, TINTS.length)
})
