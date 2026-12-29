const test = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { readFileSync } = require('node:fs')
const { start, recipes, SCRIPT } = require('./helpers.cjs')

let app
test.before(async () => { app = await start() })
test.after(() => app.stop())

const rata = recipes.find(r => r.id === 'rata')

/** Une photo de couverture par recette, enregistrée sur l'appareil. */
const putPhotos = (page, ids) => page.evaluate(async ids => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 40
  canvas.getContext('2d').fillRect(0, 0, 40, 40)
  const data = await (await new Promise(done => canvas.toBlob(done, 'image/jpeg'))).arrayBuffer()
  await new Promise(done => {
    const req = indexedDB.open('Recettes')
    req.onsuccess = () => {
      const tx = req.result.transaction('photos', 'readwrite')
      for (const id of ids) tx.objectStore('photos').put({ id, data, queued: 0 })
      tx.oncomplete = () => { req.result.close(); done() }
    }
  })
}, ids)

test('cent photos : celles du haut s’affichent encore au retour', async () => {
  const p = await app.phone(), { page } = p
  const many = Array.from({ length: 100 }, (_, i) => ({ ...rata, id: `p${i}`, title: `Recette ${String(i).padStart(3, '0')}`, photos: [`photo-${i}`] }))
  await app.open(page, { recipes: many })
  await putPhotos(page, many.map(r => r.photos[0]))
  await page.reload()
  await page.locator('.plate img').first().waitFor()
  const bottom = () => page.evaluate(() => { scrollBy(0, 600); return scrollY + innerHeight >= document.documentElement.scrollHeight - 2 })
  while (!await bottom()) await page.waitForTimeout(40)
  await page.getByRole('link', { name: 'Réglages' }).click()
  await page.getByRole('heading', { name: 'Réglages' }).waitFor()
  await page.goto(`${app.site}#/r/p0`)
  await page.locator('.hero .plate img').waitFor()
  await page.waitForFunction(() => document.querySelector('.hero .plate img').complete)
  assert.ok(await page.evaluate(() => document.querySelector('.hero .plate img').naturalWidth) > 0, 'photo cassée')
  assert.deepEqual(p.errors, [])
})

test('courses : ajouter une recette et un article, cocher, reprendre', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/r/rata' })
  const shop = page.getByRole('button', { name: '+ Ajouter aux courses' })
  const top = async locator => (await locator.boundingBox()).y
  assert.ok(await top(shop) > await top(page.locator('.ingredients')), 'le bouton suit les ingrédients')
  assert.ok(await top(shop) < await top(page.getByRole('heading', { name: 'Préparation' })), 'le bouton précède les étapes')
  await shop.click()
  await page.getByText('7 ingrédients ajoutés aux courses').waitFor()
  await page.goto(`${app.site}#/courses`)
  await page.getByLabel('Ajouter un article').fill('2 laitues')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await page.getByRole('button', { name: /^2 laitues/ }).click()
  await page.getByRole('heading', { name: 'Courses (7)' }).waitFor()
  await p.shot('courses')
  await page.getByLabel('Ajouter un article').fill('1 laitue')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await page.getByRole('heading', { name: 'Courses (8)' }).waitFor()
  assert.equal(await page.getByRole('button', { name: /^1 laitue/ }).getAttribute('aria-pressed'), 'false')
  assert.deepEqual(p.errors, [])
})

test('courses vers Alexa : en attente sans réseau, renvoyées à l’ouverture, puis confirmées', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/r/rata' })
  await page.getByRole('button', { name: '+ Ajouter aux courses' }).click()
  await page.getByText('7 ingrédients ajoutés aux courses').waitFor()
  await page.goto(`${app.site}#/courses`)
  await page.getByRole('heading', { name: 'Courses (7)' }).waitFor()
  const send = page.getByRole('button', { name: 'Envoyer à Alexa' })
  assert.equal(await send.count(), 0, 'sans base familiale, pas de bouton')
  await page.evaluate(link => localStorage.setItem('recettes.link', JSON.stringify(link)), SCRIPT)
  await page.reload()
  await send.waitFor()
  await p.shot('courses-alexa-avant')

  await p.context.unroute('https://script.google.com/**')
  await p.context.route('https://script.google.com/**', route => route.abort())
  await send.click()
  await page.getByText('Les 7 articles restent en attente et repartiront à la prochaine ouverture.').waitFor()
  assert.equal(await send.count(), 0, 'tout est coché')
  assert.deepEqual(p.house('listTake').articles, [])

  await p.context.unroute('https://script.google.com/**')
  await p.serveScript()
  await page.reload()
  await page.getByText('7 articles en attente d’Alexa. Home Assistant passe toutes les 5 minutes.').waitFor()
  await p.shot('courses-alexa-attente')
  const { articles } = p.house('listTake')
  assert.equal(articles.length, 7)
  assert.ok(articles.every(a => /^[^(]+( \(.+\))?$/.test(a.nom)), JSON.stringify(articles))
  p.house('listDone', articles.map(a => a.id))
  await page.reload()
  await page.getByText('Dans Alexa').first().waitFor()
  assert.equal(await page.getByText('Dans Alexa').count(), 7)
  assert.equal(await page.getByText(/en attente d’Alexa/).count(), 0)
  await p.shot('courses-alexa-arrive')
  assert.deepEqual(p.errors.filter(e => !/ERR_FAILED/.test(e)), [])
})

test('favori, étiquette et cuisson : filtres et compteur', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/modifier/rata' })
  await page.getByLabel('Étiquettes', { exact: true }).fill('Été')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByRole('button', { name: '#Été' }).waitFor()
  await page.goto(`${app.site}#/r/rata`)
  await page.getByRole('button', { name: 'Ajouter aux favoris' }).click()
  await page.getByRole('button', { name: 'Retirer des favoris' }).waitFor()
  await page.goto(`${app.site}#/cuisine/rata?p=4&e=${rata.steps.length}`)
  await page.getByRole('button', { name: 'Terminer' }).click()
  await page.getByText('Cuisinée 1 fois').waitFor()
  await page.goto(`${app.site}#/`)
  for (const name of ['♥ Favoris', '#Été']) {
    await page.getByRole('button', { name }).click()
    await page.waitForFunction(() => document.querySelectorAll('.shelf .plate').length === 1)
    await page.getByRole('button', { name: 'Toutes' }).click()
  }
  assert.deepEqual(p.errors, [])
})

test('sauvegarde : les photos restées dans le Drive y sont, et un autre appareil la relit', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: [{ ...rata, photos: ['photo-du-drive'] }] })
  p.store.photoAdd('photo-du-drive', Buffer.from('image').toString('base64'))
  await page.evaluate(link => localStorage.setItem('recettes.link', JSON.stringify(link)), SCRIPT)
  await page.goto(`${app.site}#/reglages`)
  await page.reload()
  await page.getByRole('heading', { name: 'Sauvegarde' }).click()
  await page.getByRole('button', { name: 'Préparer une sauvegarde' }).click()
  await page.getByText('1 recette et 1 photo.').waitFor()
  await p.shot('sauvegarde')
  // Chromium sans écran n'a pas de feuille de partage : le fichier se télécharge.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Enregistrer le fichier' }).click()])
  const file = await download.path(), unzip = (...args) => execFileSync('unzip', args, { encoding: 'utf8' })
  assert.match(unzip('-t', file), /No errors detected/)
  assert.equal(unzip('-p', file, 'photos/*/photo-du-drive.jpg'), 'image')

  const other = await app.phone()
  await app.open(other.page, { route: '/reglages' })
  await other.page.getByRole('heading', { name: 'Sauvegarde' }).click()
  await other.page.locator('.file-button input').setInputFiles({ name: 'sauvegarde.zip', mimeType: 'application/zip', buffer: readFileSync(file) })
  await other.page.getByRole('button', { name: 'Importer', exact: true }).click()
  await other.page.getByText('1 recette importée').waitFor()
  assert.equal(await other.page.evaluate(() => new Promise(done => {
    const open = indexedDB.open('Recettes')
    open.onsuccess = () => { const got = open.result.transaction('photos').objectStore('photos').get('photo-du-drive'); got.onsuccess = () => done(new TextDecoder().decode(got.result.data)) }
  })), 'image')
  assert.deepEqual([p.errors, other.errors], [[], []])
})

test('impression : le numéro ne couvre pas le texte de l’étape', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/r/rata' })
  await page.emulateMedia({ media: 'print' })
  const [end, text] = await page.evaluate(() => {
    const li = document.querySelector('.steps li'), n = getComputedStyle(li, '::before'), px = v => parseFloat(v) || 0
    const wide = n.boxSizing === 'border-box' ? px(n.width) : px(n.width) + px(n.paddingLeft) + px(n.paddingRight) + 2 * px(n.borderLeftWidth)
    return [li.getBoundingClientRect().left + li.clientLeft + px(n.left) + wide, li.querySelector('p').getBoundingClientRect().left]
  })
  assert.ok(end <= text, `numéro jusqu’à ${end}, texte à ${text}`)
  assert.deepEqual(p.errors, [])
})

test('mode Cuisiner : ingrédients en grands caractères, même nombreux', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/cuisine/rata?p=4&e=1' })
  assert.equal(await page.locator('.uses button').count(), 3)
  assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.uses button')).fontSize)) >= 20)
  assert.deepEqual(p.errors, [])
})
