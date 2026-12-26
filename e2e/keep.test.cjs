// Ce qui ne doit jamais se perdre : photos en cours d'ajout, changements faits ailleurs pendant une saisie, notes commencées.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

const tarte = recipes.find(r => r.id === 'citron')
/** Modifie la base comme le ferait une synchronisation. */
const elsewhere = (page, change) => page.evaluate(change => new Promise((resolve, reject) => {
  const req = indexedDB.open('Recettes')
  req.onsuccess = () => {
    const tx = req.result.transaction('recipes', 'readwrite'), all = tx.objectStore('recipes')
    if (change === null) all.delete('citron')
    else all.get('citron').onsuccess = e => all.put({ ...e.target.result, ...change })
    tx.oncomplete = () => { req.result.close(); resolve() }
    tx.onerror = () => reject(tx.error)
  }
}), change)
const stored = page => page.evaluate(() => new Promise(resolve => {
  const req = indexedDB.open('Recettes')
  req.onsuccess = () => { req.result.transaction('recipes').objectStore('recipes').getAll().onsuccess = e => { req.result.close(); resolve(e.target.result) } }
}))
/** Une grande image, longue à réduire. */
const bigPhoto = page => page.evaluate(() => {
  const c = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 })
  c.getContext('2d').fillRect(0, 0, 2000, 3000)
  return c.toDataURL('image/jpeg').split(',')[1]
}).then(data => ({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') }))

test('enregistrer attend la fin de l’ajout des photos', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [tarte], route: '/modifier/citron' })
  await page.getByLabel('Titre').fill('Tarte de Camille')
  const photo = await bigPhoto(page)
  await page.locator('.form .shots input').first().setInputFiles([photo, photo, photo, photo])
  await page.getByRole('button', { name: 'Ajout des photos…' }).waitFor()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('heading', { name: 'Tarte de Camille' }).waitFor()
  assert.equal((await stored(page))[0].photos.length, 4)
  await page.goto(`${app.site}#/modifier/citron`)
  await page.getByLabel('Titre').waitFor()
  assert.equal(await page.getByText('Ta saisie en cours a été retrouvée.').count(), 0)
  assert.deepEqual(p.errors, [])
})

test('modifiée ailleurs pendant ma saisie : les deux changements restent, et le conflit se tranche', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [tarte], route: '/modifier/citron' })
  await page.getByLabel('Titre').fill('Mon titre')
  await elsewhere(page, { cook: 50, title: 'Autre titre' })
  await page.reload()
  await page.getByText('Ta saisie en cours a été retrouvée.').waitFor()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByText(/ou un autre appareil : titre\./).waitFor()
  await p.shot('conflit')
  await page.getByRole('button', { name: 'Garder ma version' }).click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await page.waitForFunction(() => !location.hash.includes('modifier'))
  const [r] = await stored(page)
  assert.deepEqual([r.title, r.cook], ['Mon titre', 50])
  assert.deepEqual(p.errors, [])
})

test('supprimée ailleurs pendant ma saisie : rien n’est perdu', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [tarte], route: '/modifier/citron' })
  await page.getByLabel('Titre').fill('Sauvée')
  await elsewhere(page, null)
  await page.reload()
  await page.getByText(/a été supprimée entre-temps/).waitFor()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('heading', { name: 'Sauvée' }).waitFor()
  assert.deepEqual((await stored(page)).map(r => r.title), ['Sauvée'])
  await page.goto(`${app.site}#/modifier/inconnue`)
  await page.getByRole('heading', { name: 'Recette introuvable' }).waitFor()
  assert.deepEqual(p.errors, [])
})

test('réponse corrigée : prévient avant d’effacer mes corrections, garde les photos', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { route: '/importer' })
  const reply = cost => JSON.stringify({
    titre: 'Riz', categorie: 'Plats', personnes: 2, difficulte: 'Facile', cout: cost, preparation: 5, cuisson: 10, repos: 0, source: '',
    ingredients: [{ id: 'i1', nom: 'riz', pluriel: 'riz', quantite: 'un bol', unite: 'g' }], etapes: [{ texte: 'Cuis {1}.', minutes: 10, usages: [{ ingredient: 'i1', part: 1 }] }],
  })
  const area = page.getByLabel('Réponse de l’IA'), verify = page.getByRole('button', { name: 'Vérifier' })
  await area.fill(reply(null))
  await verify.click()
  await page.getByText('riz : quantité « un bol » illisible, comptée « à volonté »').first().waitFor()
  await page.locator('.form .shots input').nth(1).setInputFiles(await bigPhoto(page))
  await page.locator('.form .thumb img').waitFor()
  await page.getByLabel('Titre').fill('Riz de Camille')

  await page.getByRole('button', { name: 'Copier la demande de correction' }).click()
  await page.getByText('Demande de correction copiée').waitFor()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /"titre": "Riz de Camille"/)

  await page.getByLabel('Titre').fill('Riz pilaf')
  await area.fill(reply('€'))
  await verify.click()
  await page.getByText('Remplacer la recette ci-dessous ?').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.getByLabel('Titre').inputValue(), 'Riz pilaf')
  await verify.click()
  await page.getByRole('button', { name: 'Remplacer', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.form input').value === 'Riz')
  await page.locator('[data-field="steps.0"] .thumb img').waitFor()
  assert.deepEqual(p.errors, [])
})

test('une note commencée se retrouve après un changement d’étape', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [tarte], route: '/cuisine/citron' })
  await page.evaluate(() => localStorage.setItem('recettes.name', '"Camille"'))
  await page.getByRole('button', { name: '+ Note' }).click()
  await page.getByLabel('Ta note').fill('Pas fini')
  await page.getByRole('button', { name: 'Suivant' }).click()
  await page.getByRole('heading', { name: 'Étape 2 sur 4' }).waitFor()
  assert.equal(await page.getByLabel('Ta note').count(), 0)
  await page.reload()
  await page.getByRole('button', { name: 'Précédent' }).click()
  assert.equal(await page.getByLabel('Ta note').inputValue(), 'Pas fini')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.locator('.note p').getByText('Pas fini').waitFor()
  await page.reload()
  await page.locator('.note p').getByText('Pas fini').waitFor()
  assert.equal(await page.getByLabel('Ta note').count(), 0)
  assert.deepEqual(p.errors, [])
})
