import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { duration, phrase, portions, scaled } from '../src/quantities.ts'

const all = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url)))
const tarte = all.find(r => r.id === 'citron'), rata = all.find(r => r.id === 'rata')
const ing = more => ({ id: 'i', name: 'x', plural: 'x', qty: 1, unit: '', whole: false, grams: null, kcal: null, protein: null, fat: null, carbs: null, ...more })
const sucre = ing({ qty: 200, unit: 'g' }), oeufs = ing({ qty: 5, whole: true })
const text = segments => segments.map(x => x.qty ?? x).join('')

test('au nombre d’origine, la recette est inchangée', () => {
  assert.equal(portions(ing({ qty: 128, unit: 'g' }), [1 / 3, 1 / 3, 1 / 3], 6, 6).total, 128)
  assert.equal(portions(ing({ qty: 1.3, unit: 'kg' }), [1], 4, 4).total, 1.3)
  assert.equal(portions(ing({ qty: 2.5, whole: true }), [1], 4, 4).total, 2.5)
  assert.deepEqual(portions(oeufs, [.6, .4], 6, 6), { total: 5, parts: [3, 2] })
})

test('le total est toujours la somme des étapes', () => {
  assert.deepEqual(portions(sucre, [.5, .5], 1, 6), { total: 33, parts: [17, 16] })
  assert.deepEqual(portions(oeufs, [.6, .4], 1, 6), { total: 1, parts: [.5, .5] })
})

test('toutes les recettes, de 1 à 50 personnes : parts positives, somme exacte, proche du calcul exact', () => {
  for (const r of all) for (let n = 1; n <= 50; n++) for (const i of r.ingredients) {
    const shares = r.steps.flatMap(s => s.uses).filter(u => u.ing === i.id).map(u => u.share)
    const { total, parts } = portions(i, shares, n, r.servings)
    const where = `${r.id} ${i.plural} ${n}`
    assert.ok(parts.every(p => p > 0), where)
    assert.ok(Math.abs(parts.reduce((a, b) => a + b, 0) - total) < 1e-9, where)
    const exact = i.qty * n / r.servings
    // Au plus 10 % d'écart pour ce qui se pèse, une demi-unité d'arrondi pour ce qui se compte.
    const margin = i.whole ? .5 : ['g', 'kg', 'cl'].includes(i.unit) ? exact * .1 : .25
    if (n >= r.servings) assert.ok(Math.abs(total - exact) <= margin + 1e-9, `${where} : ${total} au lieu de ${exact}`)
  }
})

test('un ingrédient absent des étapes garde sa quantité', () =>
  assert.deepEqual(portions(sucre, [], 3, 6), { total: 100, parts: [] }))

test('à volonté', () => assert.deepEqual(portions(ing({ qty: null }), [1], 8, 4), { total: null, parts: [null] }))

test('français', () => {
  const cases = [
    [{ name: 'aubergine', plural: 'aubergines' }, .5, '½ aubergine'],
    [{ name: 'aubergine', plural: 'aubergines' }, 1.5, '1 ½ aubergine'],
    [{ name: 'aubergine', plural: 'aubergines' }, 2, '2 aubergines'],
    [{ plural: 'tomates mûres', unit: 'g' }, 600, '600 g de tomates mûres'],
    [{ plural: 'huile d’olive', unit: 'c. à s.' }, .5, '½ c. à s. d’huile d’olive'],
    [{ plural: 'vinaigre', unit: 'c. à c.' }, 1.25, '1 ¼ c. à c. de vinaigre'],
    [{ plural: 'haricots verts', unit: 'g' }, 200, '200 g de haricots verts'],
    [{ plural: 'Hareng', unit: 'g' }, 200, '200 g de Hareng'],
    [{ plural: 'yaourt', unit: 'g' }, 125, '125 g de yaourt'],
    [{ plural: 'œufs battus', unit: 'g' }, 50, '50 g d’œufs battus'],
    [{ plural: 'épinards', unit: 'g' }, 50, '50 g d’épinards'],
    [{ plural: 'sel', unit: 'pincée' }, 2, '2 pincées de sel'],
    [{ plural: 'levure', unit: 'sachet' }, 1.5, '1 ½ sachet de levure'],
    [{ plural: 'potimarron', unit: 'kg' }, .25, '250 g de potimarron'],
    [{ plural: 'lait', unit: 'l' }, 1.5, '1,5 l de lait'],
    [{ plural: 'lait', unit: 'l' }, .25, '25 cl de lait'],
    [{ name: 'sel', plural: 'sel', qty: null }, null, 'sel'],
  ]
  for (const [i, n, expected] of cases) assert.equal(phrase(ing(i), n), expected)
  assert.equal(phrase(oeufs, 1, ['blanc', 'blancs']), '1 blanc')
  assert.equal(phrase(oeufs, 3, ['blanc', 'blancs']), '3 blancs')
})

test('la tarte au citron pour 6', () => {
  const s = scaled(tarte, 6)
  assert.equal(text(s.steps[1]), 'Fouette le jus et les zestes de 4 citrons jaunes avec 100 g de sucre et 3 œufs, puis épaissis à feu doux avec 80 g de beurre.')
  assert.equal(text(s.steps[3]), 'Monte 2 blancs avec 100 g de sucre, poche et dore au four.')
  assert.deepEqual(s.uses[3], ['2 blancs', '100 g de sucre'])
  assert.deepEqual(s.ingredients[3], { id: 'citron-i4', amount: '5', name: 'œufs' })
})

test('la ratatouille pour 8 et pour 2', () => {
  assert.match(text(scaled(rata, 8).steps[0]), /^Coupe 4 aubergines, 6 courgettes et 4 poivrons rouges/)
  assert.deepEqual(scaled(rata, 2).ingredients[0], { id: 'rata-i1', amount: '1', name: 'aubergine' })
  assert.deepEqual(scaled(rata, 2).ingredients[3], { id: 'rata-i4', amount: '300 g', name: 'tomates mûres' })
})

test('repère sans usage ou usage sans ingrédient : rien ne casse', () => {
  const broken = { ...tarte, steps: [{ ...tarte.steps[0], text: 'Mélange {1} et {9}.', uses: [{ ing: 'inconnu', share: 1 }] }] }
  assert.equal(text(scaled(broken, 6).steps[0]), 'Mélange … et ….')
})

test('durées', () => {
  for (const [m, t] of [[0, '0 min'], [45, '45 min'], [60, '1 h'], [85, '1 h 25'], [125, '2 h 05'], [1500, '25 h']]) assert.equal(duration(m), t)
})

test('recette en cours de saisie, parts incomplètes : chaque part reste juste', () =>
  assert.deepEqual(portions(oeufs, [.4], 6, 6), { total: 5, parts: [2] }))

const said = (i, shares, n = 4, base = 4) => { const { total, parts } = portions(ing(i), shares, n, base); return [total, ...parts].map(q => phrase(ing(i), q)) }
test('au nombre d’origine, chaque étape montre exactement sa part', () => {
  const oeuf = { name: 'œuf', plural: 'œufs', whole: true }, th = [1 / 3, 1 / 3, 1 / 3]
  assert.deepEqual(said({ ...oeuf, qty: 1 }, [.5, .5]), ['1 œuf', '½ œuf', '½ œuf'])
  assert.deepEqual(said({ ...oeuf, qty: 2 }, th), ['2 œufs', '⅔ œuf', '⅔ œuf', '⅔ œuf'])
  assert.deepEqual(said({ name: 'oignon', plural: 'oignons', qty: 1 }, th), ['1 oignon', '⅓ oignon', '⅓ oignon', '⅓ oignon'])
  assert.deepEqual(said({ plural: 'farine', qty: 1, unit: 'kg' }, [.97, .03]), ['1 kg de farine', '970 g de farine', '30 g de farine'])
  assert.deepEqual(said({ plural: 'lait', qty: 1, unit: 'l' }, [.98, .02]), ['1 l de lait', '98 cl de lait', '2 cl de lait'])
  assert.deepEqual(said({ plural: 'sucre', qty: 450, unit: 'g' }, [.444, .556]), ['450 g de sucre', '200 g de sucre', '250 g de sucre'])
  assert.deepEqual(said({ plural: 'sucre', qty: 128, unit: 'g' }, th), ['128 g de sucre', '43 g de sucre', '42 g de sucre', '43 g de sucre'])
})
test('une petite part ne gonfle jamais le total', () => {
  for (const i of [{ qty: 1, whole: true }, { qty: 1 }, { qty: 1, unit: 'kg' }, { qty: 1, unit: 'l' }, { qty: 100, unit: 'g' }, { qty: 2, unit: 'c. à s.' }]) {
    for (const small of [.01, .03, .1, 1 / 3]) for (let n = 1; n <= 50; n++) {
      const { total, parts } = portions(ing(i), [1 - small, small], n, 4), exact = i.qty * n / 4
      const where = `${JSON.stringify(i)} ${small} ${n} : ${total} ${parts}`
      assert.ok(Math.abs(parts[0] + parts[1] - total) < 1e-9, where)
      assert.ok(parts.every(p => p > 0), where)
      assert.ok(total <= Math.max(exact * 1.25, i.whole ? exact + .5 : 0, i.whole ? 1 : 0) + 1e-9, where)
      if (n === 4) assert.ok(Math.abs(parts[1] - i.qty * small) <= i.qty * small * .03 + 1e-9, where)
    }
  }
})
