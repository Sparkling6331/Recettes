const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, SCRIPT } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

test('relier par le script, tester, puis inviter un second téléphone', async () => {
  const a = await app.phone()
  await a.page.goto(app.site)
  await a.page.getByRole('link', { name: 'Relier la base familiale' }).click()
  await a.shot('reglages-vide')
  await a.page.getByText('J’ai installé le script').click()
  await a.page.getByLabel('Adresse du script').fill('https://exemple.com/exec')
  await a.page.getByLabel('Code familial').fill(SCRIPT.code)
  await a.page.getByRole('button', { name: 'Relier cet appareil' }).click()
  await a.page.getByRole('alert').getByText(/script\.google\.com/).waitFor()
  await a.page.getByLabel('Adresse du script').fill(` ${SCRIPT.url} `)
  await a.page.getByRole('button', { name: 'Relier cet appareil' }).click()
  await a.page.getByText('Cet appareil est relié', { exact: true }).waitFor()
  await a.page.getByRole('button', { name: 'Tester la connexion' }).click()
  await a.page.getByText('Tout fonctionne sur cet appareil.').waitFor()
  await a.shot('reglages-test-reussi')
  assert.equal(a.store.trashed.length, 1)
  await a.page.getByRole('button', { name: 'Copier l’invitation' }).click()
  await a.page.getByText(/Invitation copiée/).waitFor()
  const invitation = await a.page.evaluate(() => navigator.clipboard.readText())
  assert.ok(!invitation.includes(SCRIPT.code))

  const b = await app.phone({ store: a.store })
  await b.page.goto(`${app.site}#/reglages`)
  await b.page.getByLabel('Colle le message reçu').fill(`Voici !\n${invitation}`)
  await b.page.getByRole('button', { name: 'Rejoindre la base' }).click()
  await b.page.getByRole('button', { name: 'Tester la connexion' }).click()
  await b.page.getByText('Tout fonctionne sur cet appareil.').waitFor()
  assert.deepEqual([...a.errors, ...b.errors], [])
})

test('mauvais code : le message dit quoi faire', async () => {
  const p = await app.phone()
  await p.page.goto(app.site)
  await p.page.evaluate(link => localStorage.setItem('recettes.link', JSON.stringify(link)), { ...SCRIPT, code: 'ancien' })
  await p.page.goto(`${app.site}#/reglages`); await p.page.reload()
  await p.page.getByRole('button', { name: 'Tester la connexion' }).click()
  await p.page.getByRole('alert').getByText(/Demande une nouvelle invitation/).waitFor()
  await p.shot('reglages-code-refuse')
})

test('deux téléphones partagent la liste de courses', async () => {
  const a = await app.phone(), b = await app.phone({ store: a.store })
  for (const p of [a, b]) {
    await p.page.goto(app.site)
    await p.page.evaluate(link => localStorage.setItem('recettes.link', JSON.stringify(link)), SCRIPT)
    await p.page.goto(`${app.site}#/courses`); await p.page.reload()
  }
  /** Comme en revenant sur l'app : elle va voir ce qui a changé. */
  const wake = p => p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const until = async found => {
    for (let i = 0; i < 80 && !found(); i++) await new Promise(r => setTimeout(r, 100))
    assert.ok(found(), 'le changement n’est pas arrivé dans le Drive')
  }
  const shopping = () => JSON.parse(a.store.read() || '{"tables":{}}').tables.shopping ?? []
  const bread = p => p.page.locator('.shopping-item').filter({ hasText: 'pain' })

  await a.page.getByLabel('Ajouter un article').fill('pain')
  await a.page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await until(() => shopping().length === 1)
  await wake(b)
  await bread(b).click()
  await until(() => shopping()[0].checked)
  await wake(a)
  await a.page.locator('.shopping-item[aria-pressed=true]').waitFor()
  await a.shot('courses-partagees')

  await a.page.getByRole('button', { name: 'Vider la liste' }).click()
  await a.page.getByText('Tous les articles seront supprimés pour toute la famille.').waitFor()
  await a.page.getByRole('button', { name: 'Vider', exact: true }).click()
  await until(() => shopping().length === 0)
  await wake(b)
  await b.page.getByText('Ta liste de courses est vide.').waitFor()
  assert.deepEqual([...a.errors, ...b.errors], [])
})

test('courses : ce qui est arrivé dans Alexa depuis plus de trois jours disparaît à l’ouverture', async () => {
  const p = await app.phone()
  await p.page.goto(app.site)
  await p.page.locator('h1').waitFor()
  await p.page.evaluate(() => new Promise((resolve, reject) => {
    const item = (id, days) => ({ id, key: id, name: id, plural: id, qty: null, unit: '', aisle: 'Autres', checked: true, sources: [], alexa: id, arrived: true, at: 1, updatedAt: Date.now() - days * 86_400_000 })
    const req = indexedDB.open('Recettes')
    req.onsuccess = () => {
      const tx = req.result.transaction('shopping', 'readwrite')
      for (const row of [item('lait', 4), item('pain', 2)]) tx.objectStore('shopping').put(row)
      tx.oncomplete = () => { req.result.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
  }))
  await p.page.goto(`${app.site}#/courses`); await p.page.reload()
  await p.page.locator('.shopping-item').filter({ hasText: 'pain' }).waitFor()
  await p.page.locator('.shopping-item').filter({ hasText: 'lait' }).waitFor({ state: 'detached' })
  assert.deepEqual(p.errors, [])
})
