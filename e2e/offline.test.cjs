const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, SCRIPT, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

const red = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')

test('hors ligne : rouvrir l’app, voir la photo, cuisiner, noter ; tout part au retour du réseau', async () => {
  const p = await app.phone({ serviceWorkers: 'allow' }), { page, context } = p
  await app.open(page)
  await page.evaluate(l => { localStorage.setItem('recettes.link', JSON.stringify(l)); localStorage.setItem('recettes.name', '"Camille"') }, SCRIPT)
  await app.open(page, { recipes: [recipes[1]], route: '/r/citron' })
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await page.locator('.column > .shots input').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: red })
  await page.locator('.hero .plate img').waitFor()

  await context.setOffline(true)
  await context.unroute('https://script.google.com/**')
  await page.reload()
  await page.getByRole('heading', { name: 'Tarte au citron meringuée' }).waitFor()
  await page.locator('.hero .plate img').waitFor()
  assert.equal(await page.evaluate(() => document.fonts.load('16px "Gabarito Variable"').then(list => list.length > 0 && list.every(f => f.status === 'loaded'), () => false)), true)
  await page.getByRole('link', { name: 'Cuisiner' }).click()
  await page.getByRole('heading', { name: 'Étape 1 sur 4' }).waitFor()
  await page.getByRole('button', { name: '+ Note' }).click()
  await page.getByLabel('Ta note').fill('Écrite sans réseau')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.locator('.note p').getByText('Écrite sans réseau').waitFor()
  await page.goto(`${app.site}#/reglages`)
  await page.getByText('Hors ligne. Tes changements partiront dès le retour du réseau.').waitFor()

  await p.serveScript()
  await context.setOffline(false)
  await page.getByText(/^À jour/).waitFor()
  assert.equal(JSON.parse(p.store.read()).tables.notes[0].text, 'Écrite sans réseau')
  assert.equal(p.store.adds, 1)
})
