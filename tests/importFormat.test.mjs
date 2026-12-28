import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { asNumber, buildFixRequest, buildRequest, check, readReply, writeReply } from '../src/importFormat.ts'
import { scaled } from '../src/quantities.ts'

const all = JSON.parse(readFileSync(new URL('./fixtures/recipes.json', import.meta.url)))
const tarte = all.find(r => r.id === 'citron')
const cats = [{ id: 'entrees', name: 'Entrées', order: 1 }, { id: 'desserts', name: 'Desserts', order: 2 }]

/** La tarte telle qu'une IA la renverrait. */
const reply = change => {
  const r = {
    format: 'recettes-1', titre: tarte.title, categorie: 'Desserts', personnes: 6, difficulte: 'Difficile', cout: '€€', preparation: 40, cuisson: 35, repos: 120, source: 'https://exemple.fr/tarte',
    ingredients: tarte.ingredients.map((i, n) => ({ id: `i${n + 1}`, nom: i.name, pluriel: i.plural, quantite: i.qty, unite: i.unit, indivisible: i.whole, grammes: i.grams, calories: i.kcal, proteines: i.protein, lipides: i.fat, glucides: i.carbs })),
    etapes: tarte.steps.map(s => ({ texte: s.text, minutes: s.minutes, usages: s.uses.map(u => ({ ingredient: u.ing.replace('citron-', ''), part: u.share, ...(u.label && { libelle: u.label, libelles: u.labelPlural }) })) })),
  }
  change?.(r)
  return JSON.stringify(r)
}
const read = change => readReply(reply(change), cats).recipe
const edit = change => { const r = read(); change(r); return r }
const fields = (recipe, level) => check(recipe).filter(i => i.level === level).map(i => i.field)
const blocks = r => fields(r, 'block'), warns = r => fields(r, 'warn')

test('une réponse complète passe sans aucune remarque', () => {
  const r = read()
  assert.deepEqual(check(r), [])
  assert.equal(r.category, 'desserts')
  assert.deepEqual([r.difficulty, r.cost, r.prep, r.cook, r.rest, r.servings, r.source], ['Difficile', '€€', 40, 35, 120, 6, 'https://exemple.fr/tarte'])
  assert.deepEqual(scaled(r, 6).uses[3], ['2 blancs', '100 g de sucre'])
})

test('chaque lecture donne de nouveaux identifiants', () => {
  const a = read(), b = read()
  assert.notEqual(a.id, b.id)
  assert.equal(new Set([...a.ingredients, ...b.ingredients, ...a.steps, ...b.steps].map(x => x.id)).size, 18)
})

test('JSON seul, dans un bloc de code ou entouré de texte', () => {
  const json = reply()
  for (const t of [json, '```json\n' + json + '\n```', 'Voici {ta recette} :\n' + json + '\nBon appétit {:', `[${json}]`, `{"recette":${json}}`]) {
    assert.equal(readReply(t, cats).recipe?.title, 'Tarte au citron meringuée', t.slice(0, 30))
  }
})

test('accolades et guillemets dans le texte d’une étape', () =>
  assert.equal(read(r => { r.etapes[0].texte = 'Fais un "puits" } puis {1}.' }).steps[0].text, 'Fais un "puits" } puis {1}.'))

test('guillemets typographiques : lus comme des guillemets droits', () => {
  const json = JSON.stringify(JSON.parse(reply(r => { r.etapes[0].texte = 'Fais un puits, puis {1}.' })), null, 2)
  // Un sur deux ouvre, l'autre ferme, comme le fait le clavier du téléphone.
  const curl = (text, open, close) => { let n = 0; return text.replace(/"/g, () => (n++ % 2 ? close : open)) }
  const whole = readReply(json, cats).recipe
  const plain = r => JSON.stringify([r.title, r.category, r.servings, r.source, r.ingredients.map(i => ({ ...i, id: 0 })), r.steps.map(s => [s.text, s.minutes, s.uses.map(u => u.share)])])
  for (const [open, close] of [['“', '”'], ['”', '”'], ['„', '“'], ['«\u00a0', '\u00a0»'], ['« ', ' »'], ['"', '”']]) {
    for (const text of [curl(json, open, close), `Voici “ta recette” {prête} :\n${curl(json, open, close)}\nBon appétit “chef” !`]) {
      assert.equal(plain(readReply(text, cats).recipe), plain(whole), `${open} ${close}`)
    }
  }
})

test('guillemets typographiques : ceux du texte y restent', () => {
  const step = text => readReply(`{“titre”: “Essai”, “etapes”: [{“texte”: “${text}”, “minutes”: null}]}`, cats).recipe.steps[0].text
  assert.equal(step('Fais un “puits”, puis verse.'), 'Fais un “puits”, puis verse.')
  assert.equal(step('Fais un \\”puits\\” au centre.'), 'Fais un "puits" au centre.')
  assert.equal(step('Fais un « puits » au centre.'), 'Fais un « puits » au centre.')
  assert.equal(step('Première ligne\nseconde'), 'Première ligne\nseconde')
})

test('boisson sans nombre de personnes : l’app compte les verres de 15 cl', () => {
  const drink = (ingredients, other) => readReply(JSON.stringify({ titre: 'Essai', categorie: 'Boissons', personnes: null, ingredients: ingredients.map(([quantite, unite]) => ({ nom: 'x', quantite, unite })), ...other }), cats)
  const glasses = (...args) => { const r = drink(...args); return [r.recipe.servings, r.glasses?.cl] }
  assert.deepEqual(glasses([[50, 'cl'], [1, 'l'], [100, 'g'], [null, '']]), [10, 15])
  assert.deepEqual(glasses([[5, 'cl'], [2, 'c. à s.']]), [1, 8], 'un petit cocktail fait un verre')
  assert.deepEqual(glasses([[1, 'bouteille'], [75, 'cl']]), [10, 15])
  assert.deepEqual(glasses([[10, 'l']]), [50, 20], 'pas plus que ce que la fiche sait afficher')
  assert.deepEqual(glasses([[1, 'l']], { personnes: 4 }), [4, undefined], 'le nombre de la source est gardé')
  assert.deepEqual(glasses([[1, 'l']], { categorie: 'Apéro', titre: 'Cocktail du jardin' }), [7, 14])
  assert.deepEqual(glasses([[1, 'l']], { categorie: 'Entrées', titre: 'Soupe' }), [0, undefined], 'seulement les boissons')
  assert.deepEqual(glasses([[100, 'g']]), [0, undefined], 'aucun volume : à compléter')
})

test('boisson froide sans étape : l’app en écrit une', () => {
  const drink = (list, other) => readReply(JSON.stringify({ titre: 'Essai', categorie: 'Boissons', personnes: 4, cuisson: 0, ingredients: list.map(([nom, quantite, unite], n) => ({ id: `i${n}`, nom, quantite, unite })), etapes: [], ...other }), cats)
  const list = [['menthe', null, ''], ['eau', 1, 'l'], ['sirop', 5, 'cl'], ['citron', 2, '']]
  const said = r => scaled(r.recipe, r.recipe.servings).steps[0]?.map(s => s.qty ?? s).join('')
  const r = drink(list)
  assert.equal(said(r), 'Verse 1 l d’eau et 5 cl de sirop dans un grand récipient. Ajoute aussi : menthe et 2 citron. Mélange.')
  assert.equal(r.mixed, r.recipe.steps[0].text)
  assert.deepEqual(blocks(r.recipe).filter(f => f !== 'category'), [])
  assert.equal(said(drink([['jus', 15, 'cl']], { personnes: null })), 'Verse 15 cl de jus dans un grand verre. Mélange.')
  assert.equal(said(drink(list, { etapes: [{ texte: '', usages: [] }] })), said(r), 'une étape vide ne compte pas')
  const own = drink(list, { etapes: [{ texte: 'Secoue.', usages: [] }] })
  assert.deepEqual([own.mixed, own.recipe.steps.map(s => s.text)], [null, ['Secoue.']], 'les étapes de la source sont gardées')
  for (const other of [{ cuisson: 10 }, { categorie: 'Entrées', titre: 'Soupe' }]) assert.deepEqual([drink(list, other).mixed, blocks(drink(list, other).recipe).includes('steps')], [null, true])
  assert.equal(drink([['menthe', null, '']]).mixed, null)
})

test('nombres approximatifs acceptés', () => {
  const r = read(r => { r.personnes = '6'; r.ingredients[0].quantite = '0,5'; r.ingredients[1].quantite = '1 1/2'; r.etapes[1].usages[1].part = '1/2'; r.etapes[3].usages[1].part = '50 %' })
  assert.equal(r.servings, 6)
  assert.equal(r.ingredients[0].qty, .5)
  assert.equal(r.ingredients[1].qty, 1.5)
  assert.equal(r.steps[1].uses[1].share, .5)
  assert.equal(r.steps[3].uses[1].share, .5)
})

test('unités écrites autrement', () => {
  const units = { grammes: 'g', gr: 'g', 'cuillère à soupe': 'c. à s.', 'cuillères à café': 'c. à c.', 'c.à.s': 'c. à s.', CL: 'cl', litres: 'l', pincées: 'pincée', pièces: '', tranche: 'tranche' }
  for (const [given, kept] of Object.entries(units)) assert.equal(read(r => { r.ingredients[0].unite = given }).ingredients[0].unit, kept, given)
})

test('trois parts de 0,33 sont ramenées à 1', () => {
  const r = read(r => { r.etapes[0].usages.push({ ingredient: 'i3', part: .33 }); r.etapes[1].usages[1].part = .33; r.etapes[3].usages[1].part = .33 })
  assert.deepEqual(blocks(r), [])
  const sum = r.steps.flatMap(s => s.uses).filter(u => u.ing === r.ingredients[2].id).reduce((a, u) => a + u.share, 0)
  assert.ok(Math.abs(sum - 1) < 1e-9)
})

test('part oubliée : tout l’ingrédient s’il ne sert qu’une fois', () =>
  assert.equal(read(r => { delete r.etapes[0].usages[0].part }).steps[0].uses[0].share, 1))

test('ce qui bloque', () => {
  for (const [change, field] of [
    [r => { r.title = ' ' }, 'title'], [r => { r.category = '' }, 'category'], [r => { r.servings = 0 }, 'servings'],
    [r => { r.ingredients = [] }, 'ingredients'], [r => { r.steps = [] }, 'steps'],
    [r => { r.ingredients[0].name = '' }, 'ingredients.0.name'], [r => { r.steps[2].text = '' }, 'steps.2.text'],
    [r => { r.steps[1].text += ' {9}' }, 'steps.1.text'], [r => { r.steps[1].text += ' {0}' }, 'steps.1.text'],
    [r => { r.steps[1].uses[1].share = .2 }, 'ingredients.2.share'], [r => { r.steps[0].uses[0].ing = 'inconnu' }, 'steps.0.uses'],
  ]) assert.ok(blocks(edit(change)).includes(field), field)
})

test('à volonté : les parts ne comptent pas', () =>
  assert.deepEqual(check(edit(r => { r.ingredients[2].qty = null; r.ingredients[2].grams = null; r.steps[1].uses[1].share = 0 })), []))

test('ce qui avertit sans bloquer', () => {
  const r = edit(r => { r.difficulty = r.cost = r.prep = r.cook = r.rest = null; r.ingredients[0].grams = null; r.ingredients[1].kcal = null; r.steps[1].uses.splice(3, 1); r.steps[1].text = 'Fouette {1}, {2} et {3}.' })
  assert.deepEqual(blocks(r), [])
  assert.deepEqual(warns(r).sort(), ['cook', 'cost', 'difficulty', 'ingredients.0.grams', 'ingredients.1.grams', 'ingredients.4.unused', 'prep', 'rest'])
})

test('valeurs absurdes : traitées comme manquantes', () => {
  const r = read(r => { r.difficulte = 'Fastoche'; r.cout = '12 €'; r.preparation = -5; r.cuisson = 'longtemps'; r.ingredients[0].grammes = {} })
  assert.deepEqual([r.difficulty, r.cost, r.prep, r.cook, r.ingredients[0].grams], [null, null, null, null, null])
})

test('réponse aux champs manquants ou mal typés : lue sans planter', () => {
  for (const json of ['{"titre":"X"}', '{"titre":"X","ingredients":null,"etapes":"non"}', '{"titre":3,"ingredients":[null,"sel"],"etapes":[null,{"usages":[null]}]}']) {
    assert.ok(blocks(readReply(json, cats).recipe).length > 0, json)
  }
})

test('quantité écrite en dur', () => {
  const withText = t => warns(edit(r => { r.steps[2].text = t })).includes('steps.2.text')
  for (const t of ['Ajoute 100 g de sucre', 'Verse 2 c. à s. d’huile', 'Ajoute 2 cuillères à soupe', 'Verse 1,5 l d’eau', 'Casse 3 œufs', 'Ajoute 1 pincée de sel']) assert.ok(withText(t), t)
  for (const t of ['Cuis 20 min à 180 °C', 'Étale sur 3 mm', 'Coupe en 8 parts', 'Laisse 2 h au frais', 'Coupe en 2 lanières', 'Ajoute {1} en 3 fois']) assert.ok(!withText(t), t)
})

test('réponse illisible : message utile', () => {
  assert.match(readReply('Je ne peux pas ouvrir ce lien.', cats).error, /colle le texte de la page/)
  assert.match(readReply('', cats).error, /colle le texte de la page/)
  assert.match(readReply(reply().slice(0, 900), cats).error, /incomplète/)
  assert.match(readReply(reply().slice(0, 900).replaceAll('"', '”'), cats).error, /incomplète/)
})

test('catégorie retrouvée sans accent ni majuscule, sinon à choisir', () => {
  assert.equal(read(r => { r.categorie = 'entrees' }).category, 'entrees')
  assert.equal(read(r => { r.categorie = 'Dessert' }).category, 'desserts')
  assert.equal(read(r => { r.categorie = 'Goûter' }).category, '')
})

test('la demande cite les catégories, et la correction cite les points et la réponse', () => {
  const request = buildRequest(['Entrées', 'Goûter'])
  assert.match(request, /une seule parmi Entrées, Goûter\./)
  assert.ok(!request.includes('{CATEGORIES}'))
  const fix = buildFixRequest([{ level: 'warn', field: 'cost', message: 'Coût manquant' }], '{"titre":"X"}')
  assert.match(fix, /- Coût manquant/)
  assert.ok(fix.includes('{"titre":"X"}'))
})

test('la demande dit quoi faire de plusieurs photos et des valeurs imprimées', () => {
  const request = buildRequest(['Desserts'])
  for (const rule of [/Plusieurs photos ou textes montrent une seule et même recette/, /exactement comme dans la source/, /Ignore les publicités/, /coût de la recette par le coût d'une portion/, /leur total par personne y corresponde/]) assert.match(request, rule)
})

test('l’exemple donné dans la demande suit ses propres règles', () => {
  const r = readReply(buildRequest(['Desserts']), cats).recipe
  assert.deepEqual(blocks(r).sort(), ['category', 'title'], 'seuls les champs laissés vides bloquent')
  assert.deepEqual(scaled(r, 4).uses, [['3 œufs'], ['2 blancs']])
})

test('nombres écrits à la main', () => {
  for (const [t, n] of [['1 000', 1000], ['1 500', 1500], ['1\u202f500,5', 1500.5], ['½', .5], ['1½', 1.5], ['2 ¼', 2.25], ['⅓', 1 / 3], ['1 1/2', 1.5], ['3/4', .75], ['12', 12], ['2 à 3', 2], ['', null], ['une poignée', null]]) {
    assert.equal(asNumber(t), n, t)
  }
})

test('quantité illisible : signalée, au lieu de devenir « à volonté » en silence', () => {
  const { recipe, unread } = readReply(reply(r => { r.ingredients[2].quantite = 'une poignée' }), cats)
  assert.deepEqual(unread, [{ ing: recipe.ingredients[2].id, said: 'une poignée' }])
  assert.deepEqual(readReply(reply(r => { r.ingredients[2].quantite = null }), cats).unread, [])
  assert.deepEqual(readReply(reply(r => { r.ingredients[2].quantite = 'à volonté' }), cats).unread, [])
})

test('cuillères et décilitres', () => {
  const units = { 'c. à soupe': 'c. à s.', 'c à soupe': 'c. à s.', 'C. à café': 'c. à c.', 'cuil. à café': 'c. à c.', dl: 'dl', décilitres: 'dl' }
  for (const [given, kept] of Object.entries(units)) assert.equal(read(r => { r.ingredients[0].unite = given }).ingredients[0].unit, kept, given)
})

test('jaunes et blancs qui se partagent les mêmes œufs : signalé', () => {
  const r = edit(r => { r.steps[1].uses[2] = { ...r.steps[1].uses[2], label: 'jaune', labelPlural: 'jaunes' } })
  assert.ok(check(r).some(i => i.level === 'warn' && i.field === 'ingredients.3.share' && /jaunes, blancs/.test(i.message)))
  assert.match(buildRequest([]), /un ingrédient pour chaque partie/)
})

test('la demande de correction porte la recette telle que corrigée à l’écran', () => {
  const r = edit(r => { r.title = 'Tarte de Camille'; r.steps[0].text = 'Précuis {1}.'; r.ingredients[1].qty = null; r.cost = null })
  const back = readReply(writeReply(r, cats), cats).recipe
  const bare = x => JSON.parse(JSON.stringify(scaled(x, 6)).replace(/"id":"[^"]*"/g, '""'.replace('""', '"id":""')))
  assert.deepEqual(bare(back), bare(r))
  assert.deepEqual([back.title, back.category, back.cost, back.prep, back.source], ['Tarte de Camille', 'desserts', null, 40, r.source])
  assert.deepEqual(check(back), check(r))
})
