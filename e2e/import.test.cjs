const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

const mousse = recipes.find(r => r.id === 'mousse')
/** La mousse telle qu'une IA la renverrait, avec un coût manquant. */
const reply = change => {
  const r = {
    titre: mousse.title, categorie: 'Desserts', personnes: 6, difficulte: 'Moyen', cout: null, preparation: 20, cuisson: 0, repos: 180, source: 'Essai',
    ingredients: mousse.ingredients.map(i => ({ id: i.id, nom: i.name, pluriel: i.plural, quantite: i.qty, unite: i.unit, indivisible: i.whole, grammes: i.grams, calories: i.kcal, proteines: i.protein, lipides: i.fat, glucides: i.carbs })),
    etapes: mousse.steps.map(s => ({ texte: s.text, minutes: s.minutes, usages: s.uses.map(u => ({ ingredient: u.ing, part: u.share })) })),
  }
  change?.(r)
  return 'Voici la recette :\n```json\n' + JSON.stringify(r, null, 2) + '\n```'
}
const copied = page => page.evaluate(() => navigator.clipboard.readText())
const toClipboard = (page, text) => page.evaluate(t => navigator.clipboard.writeText(t), text)

test('importer : demande, texte illisible, coût manquant, rechargement, correction, fiche', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page)
  await page.getByRole('link', { name: '+ Importer' }).click()
  await page.getByRole('button', { name: 'Copier la demande', exact: true }).click()
  await page.getByText('Demande copiée').waitFor()
  assert.match(await copied(page), /une seule parmi Apéro, Entrées, Plats/)
  await p.shot('import')

  const area = page.getByLabel('Réponse de l’IA')
  await area.fill('Je ne peux pas ouvrir ce lien.')
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await page.getByRole('alert').getByText(/colle le texte de la page/).waitFor()
  assert.equal(await area.inputValue(), 'Je ne peux pas ouvrir ce lien.')

  await toClipboard(page, reply(r => { r.titre = '' }))
  await page.getByRole('button', { name: 'Coller', exact: true }).click()
  await page.getByText('4 ingrédients et 4 étapes.').waitFor()
  const save = page.getByRole('button', { name: 'Enregistrer' })
  assert.equal(await save.isDisabled(), true)
  await page.getByRole('button', { name: 'Copier la demande de correction' }).click()
  await page.getByText('Demande de correction copiée').waitFor()
  assert.match(await copied(page), /- Titre manquant\n- Coût manquant/)
  await page.getByLabel('Titre').fill('Mousse de Camille')

  await page.reload()
  await page.getByText('4 ingrédients et 4 étapes.').waitFor()
  assert.equal(await page.getByLabel('Titre').inputValue(), 'Mousse de Camille')
  await page.getByRole('button', { name: '€€', exact: true }).click()
  await page.getByText('Rien ne manque.').waitFor()
  await page.screenshot({ path: 'e2e/captures/import-complet.png', fullPage: true })
  await save.click()
  await page.getByRole('heading', { name: 'Mousse de Camille' }).waitFor()
  await page.getByText('200 g de chocolat noir').waitFor()

  await page.getByRole('button', { name: 'Retour' }).click()
  await page.getByRole('link', { name: '+ Importer' }).click()
  assert.equal(await area.inputValue(), '')
  assert.deepEqual(p.errors, [])
})

test('importer deux fois : remplacer garde la note, garder les deux ajoute', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [mousse], route: '/r/mousse' })
  await page.evaluate(() => localStorage.setItem('recettes.name', '"Camille"'))
  await page.locator('.steps li').first().getByRole('button', { name: '+ Note' }).click()
  await page.getByLabel('Ta note').fill('Au lait, c’est bien aussi')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.locator('.note p').waitFor()

  const again = async choice => {
    await page.goto(`${app.site}#/importer`)
    await page.getByLabel('Réponse de l’IA').fill(reply(r => { r.titre = 'MOUSSE AU CHOCOLAT'; r.cout = '€' }))
    await page.getByRole('button', { name: 'Vérifier' }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await page.getByRole('button', { name: choice }).click()
    await page.getByRole('heading', { name: 'MOUSSE AU CHOCOLAT' }).waitFor()
  }
  await again('La remplacer')
  assert.match(page.url(), /\/r\/mousse$/)
  await page.getByRole('heading', { name: 'Ancienne étape' }).waitFor()
  await page.getByText('Au lait, c’est bien aussi').waitFor()
  await again('Garder les deux')
  await page.goto(`${app.site}#/`)
  await page.locator('.block').nth(1).waitFor()
  assert.equal(await page.locator('.block').count(), 2)
  assert.deepEqual(p.errors, [])
})

test('écrire une recette à la main, puis la modifier', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page)
  await page.getByRole('link', { name: 'Écrire une recette' }).click()
  await page.getByLabel('Titre').fill('Pain perdu')
  await page.getByLabel('Catégorie').selectOption({ label: 'Petit-déjeuner' })
  await page.getByLabel('Nom', { exact: true }).fill('lait')
  await page.getByLabel('Quantité', { exact: true }).fill('0,5')
  await page.getByLabel('Unité').fill('litres')
  const step = page.getByLabel('Texte de l’étape 1')
  await step.fill('Trempe le pain dans .')
  await step.evaluate(el => el.setSelectionRange(20, 20))
  await page.getByLabel('Ajouter une quantité à l’étape 1').selectOption({ label: 'lait' })
  assert.equal(await step.inputValue(), 'Trempe le pain dans {1}.')
  await page.locator('.preview').getByText('50 cl de lait').waitFor()

  await page.getByLabel('Part utilisée').selectOption({ label: 'Une quantité précise' })
  await page.getByLabel('Quantité (l)').fill('0,2')
  await page.getByText('lait : les étapes en utilisent 40 % au lieu de 100 %').first().waitFor()
  await page.getByRole('button', { name: 'Encore 1 point à corriger' }).click()
  await page.getByLabel('Part utilisée').selectOption({ label: 'Tout' })
  await p.shot('edition')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('heading', { name: 'Pain perdu' }).waitFor()

  await page.getByRole('link', { name: 'Modifier' }).click()
  await page.getByLabel('Titre').fill('Pain perdu de Camille')
  await page.reload()
  await page.getByText('Ta saisie en cours a été retrouvée.').waitFor()
  assert.equal(await page.getByLabel('Titre').inputValue(), 'Pain perdu de Camille')
  await page.getByRole('button', { name: 'Abandonner cette saisie' }).click()
  await page.getByRole('button', { name: 'Abandonner', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.form input').value === 'Pain perdu')
  await page.getByLabel('Titre').fill('Pain doré')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('heading', { name: 'Pain doré' }).waitFor()
  assert.deepEqual(p.errors, [])
})

test('boisson : verres comptés et étape écrite par l’app', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { route: '/importer' })
  await page.getByLabel('Réponse de l’IA').fill(JSON.stringify({
    titre: 'Citronnade', categorie: 'Boissons', personnes: null, difficulte: 'Facile', cout: '€', preparation: 5, cuisson: 0, repos: 0,
    ingredients: [{ id: 'i1', nom: 'eau', quantite: 1.5, unite: 'l', grammes: 1500, calories: 0, proteines: 0, lipides: 0, glucides: 0 }],
    etapes: [],
  }))
  await page.getByRole('button', { name: 'Vérifier' }).click()
  const said = page.getByText('10 verres de 15 cl environ')
  await said.waitFor()
  await page.getByText('1 ingrédient et 1 étape.').waitFor()
  await page.getByText('l’app en a écrit une simple').scrollIntoViewIfNeeded()
  await p.shot('import-boisson')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('heading', { name: 'Citronnade' }).waitFor()
  assert.equal(await page.getByLabel('Personnes', { exact: true }).innerText(), '10')
  await page.getByText('dans un grand récipient. Mélange.').waitFor()
  assert.deepEqual(p.errors, [])
})
