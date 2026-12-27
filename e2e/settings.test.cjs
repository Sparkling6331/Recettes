const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, SCRIPT, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

const titles = async page => { await page.locator('.block').first().waitFor(); return page.locator('.block h2').allInnerTexts() }
/** Une base déjà remplie par un autre téléphone. */
async function shared(list) {
  const p = await app.phone()
  await app.open(p.page, { recipes: list, route: '/reglages' })
  await joinByScript(p.page, 'Les ajouter à la base')
  await p.page.getByText(/^À jour/).waitFor()
  return p
}
async function joinByScript(page, choice) {
  await page.getByText('J’ai installé le script').click()
  await page.getByLabel('Adresse du script').fill(SCRIPT.url)
  await page.getByLabel('Code familial').fill(SCRIPT.code)
  await page.getByRole('button', { name: 'Relier cet appareil' }).click()
  if (choice) await page.getByRole('button', { name: choice }).click()
}

test('arriver avec ses recettes : les ajouter à la base', async () => {
  const a = await shared([recipes[0]]), b = await app.phone({ store: a.store })
  await app.open(b.page, { recipes: [recipes[1]], route: '/reglages' })
  await joinByScript(b.page, 'Les ajouter à la base')
  await b.page.getByText(/^À jour/).waitFor()
  await b.shot('reglages-relie')
  await b.page.goto(`${app.site}#/`)
  assert.deepEqual(await titles(b.page), ['Ratatouille confite', 'Tarte au citron meringuée'])
  await a.page.getByRole('button', { name: 'Synchroniser' }).click()
  await a.page.goto(`${app.site}#/`)
  await a.page.locator('.block').nth(1).waitFor()
  assert.deepEqual([...a.errors, ...b.errors], [])
})

test('arriver avec ses recettes : repartir de la base, puis la quitter', async () => {
  const a = await shared([recipes[0]]), b = await app.phone({ store: a.store })
  await app.open(b.page, { recipes: [recipes[1]], route: '/reglages' })
  await joinByScript(b.page, 'Repartir de la base')
  await b.page.getByRole('button', { name: 'Effacer et rejoindre' }).click()
  await b.page.getByText(/^À jour/).waitFor()
  await b.page.getByRole('button', { name: 'Quitter la base' }).click()
  await b.page.getByRole('button', { name: 'Quitter', exact: true }).click()
  await b.page.getByText('J’ai reçu une invitation').waitFor()
  await b.page.goto(`${app.site}#/`)
  assert.deepEqual(await titles(b.page), ['Ratatouille confite'])
  assert.deepEqual(JSON.parse(a.store.read()).tables.recipes.map(r => r.id), ['rata'])
  assert.deepEqual(b.errors, [])
})

test('adresse injoignable : rien n’est effacé', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [recipes[1]], route: '/reglages' })
  await page.context().route('https://script.google.com/**', r => r.abort())
  await joinByScript(page, 'Repartir de la base')
  await page.getByRole('button', { name: 'Effacer et rejoindre' }).click()
  await page.getByRole('alert').getByText(/injoignable/).waitFor()
  await page.goto(`${app.site}#/`)
  assert.deepEqual(await titles(page), ['Tarte au citron meringuée'])
})

test('code changé : l’accueil et les réglages le disent, une nouvelle invitation suffit', async () => {
  const p = await shared([recipes[0]]), { page } = p
  await page.evaluate(l => localStorage.setItem('recettes.link', JSON.stringify(l)), { ...SCRIPT, code: 'ancien' })
  await page.goto(`${app.site}#/`)
  await page.reload()
  await page.locator('.alert').getByText(/code familial est refusé/).waitFor()
  await page.locator('.alert').click()
  await page.getByText('Le code familial a changé. Demande une nouvelle invitation.').waitFor()
  await joinByScript(page)
  await page.getByText(/^À jour/).waitFor()
  assert.deepEqual(p.errors, [])
})

test('catégories : ajouter, renommer, déplacer, refuser de supprimer', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/reglages' })
  await page.getByRole('heading', { name: 'Catégories' }).click()
  await page.getByRole('button', { name: '+ Catégorie' }).click()
  await page.getByLabel('Nom', { exact: true }).fill('Goûter')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('button', { name: 'Monter Goûter' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.categories span')[7].textContent === 'Goûter')
  await page.getByRole('button', { name: 'Renommer Boissons' }).click()
  await page.getByLabel('Nom', { exact: true }).fill('goûter')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByText('« goûter » existe déjà').waitFor()
  await page.getByRole('button', { name: 'Supprimer Desserts' }).click()
  await page.getByText('Impossible : 2 recettes sont dans « Desserts »').waitFor()
  await page.getByRole('button', { name: 'Supprimer Goûter' }).click()
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.categories li').length === 8)
  await p.shot('reglages-categories')
  assert.deepEqual(p.errors, [])
})

test('copier pour Manger, avec et sans valeurs manquantes', async () => {
  const p = await app.phone(), { page } = p
  const lacking = { ...recipes[1], id: 'incomplete', ingredients: recipes[1].ingredients.map((x, i) => (i ? x : { ...x, kcal: null })) }
  await app.open(page, { recipes: [recipes[1], lacking], route: '/r/citron' })
  await page.getByRole('button', { name: 'Copier pour Manger' }).click()
  await page.getByText(/^Copiée\./).waitFor()
  assert.equal(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).ingredients.length, 5)
  await page.goto(`${app.site}#/r/incomplete`)
  await page.getByRole('button', { name: 'Copier pour Manger' }).click()
  await page.getByText(/à compléter : pâtes sablées\./).waitFor()
  await page.getByRole('button', { name: 'Compléter' }).click()
  await page.getByRole('heading', { name: 'Modifier' }).waitFor()
  assert.deepEqual(p.errors, [])
})

test('nouvelle version : annoncée, mais pas installée pendant une saisie', async () => {
  const p = await app.phone(), { page } = p
  await page.context().route('**/version.json*', r => r.fulfill({ json: { version: '99.0.0' } }))
  await app.open(page, { route: '/nouvelle' })
  await page.getByText('Nouvelle version disponible : 99.0.0').waitFor()
  await page.getByLabel('Titre').fill('En cours')
  await page.getByRole('button', { name: 'Mettre à jour' }).click()
  await page.getByText('Termine d’abord ce que tu fais.').waitFor()
  assert.equal(await page.getByLabel('Titre').inputValue(), 'En cours')
})
