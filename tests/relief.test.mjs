import test from 'node:test'
import assert from 'node:assert/strict'
import { dish, dishName } from '../src/dishes.ts'
import { lean, over, turn, walk } from '../src/relief.ts'

const angle = (css, axis) => Number(css.match(new RegExp(`rotate${axis}\\((-?[\\d.]+)deg`))[1])

test('la table : une carte se redresse en montant, sans jamais se coucher tout à fait', () => {
  const steps = Array.from({ length: 41 }, (_, i) => lean(i / 10 - 2))
  steps.forEach((a, i) => { assert.ok(a >= 0 && a <= 50); if (i) assert.ok(a >= steps[i - 1]) })
})
test('le présentoir : la carte du milieu est de face, les voisines en miroir', () => {
  assert.equal(Math.abs(angle(turn(0), 'Y')), 0)
  assert.equal(angle(turn(1), 'Y'), -angle(turn(-1), 'Y'))
})
test('le défilé : la carte du milieu est droite et centrée, les suivantes alternent de côté', () => {
  for (const i of [0, 1]) {
    assert.match(walk(0, i), /^translateX\(-?0\.0%\)/)
    for (const axis of ['Y', 'Z']) assert.equal(Math.abs(angle(walk(0, i), axis)), 0)
  }
  assert.equal(angle(walk(1, 0), 'Y'), -angle(walk(1, 1), 'Y'))
})
test('la carte ouverte part exactement de la carte touchée', () => {
  assert.equal(over({ x: 10, y: 20, width: 100, height: 50 }, { x: 0, y: 0, width: 200, height: 200 }), 'translate(-40px, -55px) scale(0.5, 0.25)')
})
test('le plat dessiné suit le titre', () => {
  const cases = { 'Tarte au citron meringuée': 'meringue', 'Velouté de potimarron': 'soup', 'Soupe de petits pois': 'green', 'Mousse au CHOCOLAT': 'chocolate', 'Crêpes': 'crepe', 'Crème brûlée': null, 'Poulet rôti': null }
  for (const [title, name] of Object.entries(cases)) assert.equal(dishName(title), name, title)
})
test('le titre n’entre jamais dans le dessin', () => {
  assert.doesNotMatch(dish('x', '<img src=x onerror=alert(1)>').join(''), /img|onerror/)
})
