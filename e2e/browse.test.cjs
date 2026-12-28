const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, SCRIPT, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

/** Une vraie image, plus grande que la limite, faite par le navigateur. */
const picture = page => page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 2400; c.height = 1200
  const g = c.getContext('2d'); g.fillStyle = '#c40'; g.fillRect(0, 0, 2400, 1200); g.fillStyle = '#fc3'; g.fillRect(700, 200, 900, 800)
  return c.toDataURL('image/png').split(',')[1]
}).then(data => ({ name: 'plat.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }))

const storedPhotos = page => page.evaluate(() => new Promise(resolve => {
  const req = indexedDB.open('Recettes')
  req.onsuccess = () => {
    const all = req.result.transaction('photos').objectStore('photos').getAll()
    all.onsuccess = async () => {
      req.result.close()
      resolve(await Promise.all(all.result.map(async p => { const b = await createImageBitmap(new Blob([p.data])); return [b.width, b.height, p.queued] })))
    }
  }
}))

test('livre vide : deux façons d’ajouter une recette', async () => {
  const p = await app.phone()
  await app.open(p.page)
  await p.page.getByText('Ton livre est vide.').waitFor()
  assert.equal(await p.page.getByRole('link', { name: 'Écrire une recette' }).count(), 1)
  assert.equal(await p.page.getByRole('link', { name: '+ Importer' }).count(), 1)
  await p.shot('accueil-vide')
  assert.deepEqual(p.errors, [])
})

test('chercher, ouvrir, adapter, cocher, noter, photographier, et tout retrouver', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes })
  await p.shot('accueil')
  const clear = page.getByRole('button', { name: 'Effacer la recherche' })
  assert.equal(await clear.count(), 0)
  await page.getByRole('button', { name: 'Desserts' }).click()
  await page.getByLabel('Rechercher').fill('zzz')
  await page.getByText('Aucune recette ici.').waitFor()
  await clear.click()
  assert.equal(await page.getByLabel('Rechercher').inputValue(), '')
  assert.equal(await page.getByLabel('Rechercher').evaluate(el => el === document.activeElement), true)
  assert.equal(await clear.count(), 0)
  assert.equal(await page.locator('.block').count(), 2)
  await page.getByRole('button', { name: 'Toutes' }).click()
  await page.getByLabel('Rechercher').fill('tomate')
  await page.getByText('Avec : tomates mûres').waitFor()
  assert.equal(await page.locator('.block').count(), 1)
  await p.shot('accueil-tomate')

  await page.locator('.block').click()
  await page.getByRole('link', { name: 'Voir la recette' }).click()
  await page.getByRole('heading', { name: 'Ratatouille confite', level: 1 }).waitFor()
  await page.waitForTimeout(700)
  await p.shot('fiche')
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Une personne de plus' }).click()
  assert.match(await page.locator('.steps li').first().innerText(), /4\saubergines/)
  await page.getByText('Recette prévue pour 4.').waitFor()
  await page.getByRole('button', { name: /courgettes/ }).click()

  await page.locator('.steps li').first().getByRole('button', { name: '+ Note' }).click()
  await page.getByLabel('Ta note').fill('Des dés <b>réguliers</b> !')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await p.shot('prenom')
  await page.getByLabel('Prénom').fill('Camille')
  await page.getByRole('button', { name: 'Continuer' }).click()
  // La note s'affiche un instant avant que la saisie se ferme.
  await page.getByRole('paragraph').filter({ hasText: 'Des dés <b>réguliers</b> !' }).waitFor()
  await page.getByLabel('Ta note').waitFor({ state: 'detached' })

  const file = await picture(page)
  await page.locator('.column > .shots input').setInputFiles(file)
  await page.locator('.hero .plate img').waitFor()
  await page.locator('.steps li').nth(1).locator('.shots input').setInputFiles(file)
  await page.locator('.steps li').nth(1).locator('.thumb img').waitFor()
  assert.equal(await page.locator('.hero .plate img').evaluate(el => getComputedStyle(el).overflow), 'hidden', 'la photo reste dans l’assiette')
  assert.deepEqual(await storedPhotos(page), [[1600, 800, 1], [1600, 800, 1]])

  await page.reload()
  await page.getByText('Des dés <b>réguliers</b> !').waitFor()
  await page.locator('.hero .plate img').waitFor()
  await page.locator('.steps li').nth(1).locator('.thumb img').waitFor()
  assert.equal(await page.locator('.pax output').innerText(), '8')
  assert.equal(await page.getByRole('button', { name: /courgettes/ }).getAttribute('aria-pressed'), 'true')
  await page.screenshot({ path: 'e2e/captures/fiche-entiere.png', fullPage: true })

  await page.locator('.thumb').first().click()
  await p.shot('photo-agrandie')
  await page.getByRole('button', { name: 'Fermer' }).click()
  await page.getByRole('button', { name: 'Retour' }).click()
  await page.getByRole('heading', { name: 'Recettes', exact: true }).waitFor()
  await page.waitForFunction(() => document.querySelector('.brand img').naturalWidth > 0)
  assert.deepEqual(p.errors, [])
})

test('modifier et supprimer : seulement ses propres notes', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/r/citron' })
  await page.evaluate(() => localStorage.setItem('recettes.name', JSON.stringify('Camille')))
  const last = page.locator('section').last()
  await last.getByRole('button', { name: '+ Note' }).click()
  await page.getByLabel('Ta note').fill('Zester avant de presser')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await last.getByRole('button', { name: 'Modifier' }).click()
  await page.getByLabel('Ta note').fill('Zester d’abord')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.locator('.note p').getByText('Zester d’abord').waitFor()
  await page.evaluate(() => localStorage.setItem('recettes.name', JSON.stringify('Dominique')))
  await page.reload()
  await page.getByText('Zester d’abord').waitFor()
  assert.equal(await last.getByRole('button', { name: 'Modifier' }).count(), 0)
  assert.deepEqual(p.errors, [])
})

test('deux téléphones : recette et photo arrivent, passent par la corbeille, puis disparaissent', async () => {
  const a = await app.phone(), b = await app.phone({ store: a.store })
  const link = p => p.page.evaluate(l => localStorage.setItem('recettes.link', JSON.stringify(l)), SCRIPT)
  await app.open(a.page); await link(a)
  await app.open(a.page, { recipes: [recipes[1]], route: '/r/citron' })
  await a.page.locator('.column > .shots input').setInputFiles(await picture(a.page))
  await a.page.locator('.hero .plate img').waitFor()
  await a.page.waitForTimeout(2000)
  assert.equal(a.store.adds, 1)

  await app.open(b.page); await link(b)
  await b.page.reload()
  await b.page.getByRole('heading', { name: 'Tarte au citron meringuée' }).waitFor()
  await b.page.locator('.block .plate img').waitFor()

  await b.page.locator('.block').click()
  await b.page.getByRole('link', { name: 'Voir la recette' }).click()
  await b.page.getByRole('button', { name: 'Supprimer la recette' }).click()
  await b.page.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await b.page.getByText('Ton livre est vide.').waitFor()
  await b.page.waitForTimeout(2000)
  await a.page.reload()
  await a.page.getByText('Recette introuvable').waitFor()

  // L'autre téléphone la restaure depuis la corbeille, photo comprise.
  assert.equal(a.store.trashed.length, 0)
  await a.page.goto(`${app.site}#/reglages`)
  await a.page.getByText('Corbeille (1)').click()
  await a.page.getByText('Effacée dans 30 jours').waitFor()
  await a.page.locator('.version').scrollIntoViewIfNeeded()
  await a.shot('corbeille')
  await a.page.getByRole('button', { name: 'Restaurer Tarte au citron meringuée' }).click()
  await a.page.getByText('La corbeille est vide.').waitFor()
  await a.page.waitForTimeout(2000)
  await b.page.reload()
  await b.page.locator('.block .plate img').waitFor()

  // Supprimée pour de bon.
  await b.page.locator('.block').click()
  await b.page.getByRole('link', { name: 'Voir la recette' }).click()
  await b.page.getByRole('button', { name: 'Supprimer la recette' }).click()
  await b.page.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await b.page.getByText('Ton livre est vide.').waitFor()
  await b.page.goto(`${app.site}#/reglages`)
  await b.page.getByText('Corbeille (1)').click()
  await b.page.getByRole('button', { name: 'Supprimer définitivement Tarte au citron meringuée' }).click()
  await b.page.getByRole('button', { name: 'Supprimer définitivement', exact: true }).click()
  await b.page.getByText('La corbeille est vide.').waitFor()
  await b.page.waitForTimeout(2000)
  assert.equal(a.store.trashed.length, 1)
  assert.deepEqual([...a.errors, ...b.errors], [])
})

const many = n => Array.from({ length: n }, (_, i) => ({ ...structuredClone(recipes[i % recipes.length]), id: `m${i}`, title: `${recipes[i % recipes.length].title} ${i}` }))
const box = (page, selector) => page.evaluate(s => { const { top, bottom } = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(top), bottom: Math.round(bottom) } }, selector)
const scrollBy = async (page, y) => { await page.evaluate(to => scrollTo(0, to), y); await page.waitForFunction(to => Math.abs(scrollY - to) < 2, y); await page.waitForTimeout(100) }

test('portrait : les filtres restent en haut, et un filtre ramène au premier résultat', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes: many(24) })
  await scrollBy(page, 1500)
  await p.shot('filtres-en-haut')
  const bar = await box(page, '.filters')
  assert.equal(bar.top, 0)
  await page.getByRole('button', { name: 'Desserts' }).click()
  await page.waitForFunction(() => scrollY < 500)
  const first = await box(page, '.table li')
  assert.ok(first.top >= bar.bottom && first.top < bar.bottom + 60, `première carte à ${first.top}, filtres jusqu’à ${bar.bottom}`)
  assert.deepEqual(p.errors, [])
})

test('paysage : le volet et les ingrédients restent en place s’ils tiennent', async () => {
  const p = await app.phone(), { page } = p, list = { ...structuredClone(recipes.find(r => r.id === 'citron')) }
  await page.setViewportSize({ width: 1180, height: 820 })
  const steps = Array.from({ length: 12 }, (_, i) => ({ ...list.steps[i % list.steps.length], id: `s${i}`, uses: [], text: 'Mélange.' }))
  const ingredients = n => Array.from({ length: n }, (_, i) => ({ ...list.ingredients[0], id: `i${i}` }))
  await app.open(page, { recipes: [{ ...list, steps }, { ...list, id: 'moyenne', steps, ingredients: ingredients(12) }, { ...list, id: 'longue', steps, ingredients: ingredients(30) }], route: '/r/citron' })
  await scrollBy(page, 700)
  const [pane, short] = [await box(page, '.finder'), await box(page, '.aside')]
  await p.shot('ingredients-fixes')
  await scrollBy(page, 1000)
  assert.deepEqual([await box(page, '.finder'), await box(page, '.aside')], [pane, short])
  assert.equal(short.top, 16)
  const dock = (await box(page, '.sheet-dock')).top
  assert.ok(short.bottom <= dock)

  // Un peu trop haute : ce sont les ingrédients qui restent, en entier.
  await page.goto(`${app.site}#/r/moyenne`)
  await scrollBy(page, 900)
  const [part, end] = [await box(page, '.ingredients'), await box(page, '.aside')]
  assert.ok(part.top >= 0 && end.bottom <= dock, `${part.top} à ${end.bottom}`)

  // Bien trop haute : elle défile avec la page, rien n'est caché.
  await page.goto(`${app.site}#/r/longue`)
  await scrollBy(page, 700)
  const before = await box(page, '.aside')
  await scrollBy(page, 900)
  assert.equal((await box(page, '.aside')).top, before.top - 200)
  assert.deepEqual(p.errors, [])
})
