const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

/** Vrai si l'élément entier est dans l'écran. */
const inside = locator => locator.evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 })

test('iPad en paysage : passer d’une fiche à l’autre par la liste, chercher, revenir', async () => {
  const p = await app.phone(), { page } = p
  await page.setViewportSize({ width: 1180, height: 820 })
  await app.open(page, { recipes })
  const titles = page.getByRole('navigation', { name: 'Recettes' })
  assert.equal(await titles.getByRole('link').count(), recipes.length)
  const tops = await page.locator('.table li').evaluateAll(list => list.map(li => Math.round(li.offsetTop)))
  assert.equal(tops.filter(t => t === tops[0]).length, 3, 'trois cartes par rangée')
  await p.shot('paysage-ipad-table')

  await titles.getByRole('link', { name: 'Ratatouille confite' }).click()
  await page.getByRole('heading', { name: 'Ratatouille confite' }).waitFor()
  assert.equal(await titles.locator('[aria-current]').innerText(), 'Ratatouille confite')
  await p.shot('paysage-ipad-fiche')
  await page.getByLabel('Rechercher').fill('citron')
  await page.getByRole('heading', { name: 'Ratatouille confite' }).waitFor()
  await titles.getByRole('link', { name: 'Tarte au citron meringuée' }).click()
  await page.getByRole('heading', { name: 'Tarte au citron meringuée' }).waitFor()
  await page.getByRole('button', { name: 'Retour' }).click()
  await page.locator('.table').waitFor()
  assert.equal(await page.getByLabel('Rechercher').inputValue(), 'citron')

  // En redressant l'iPad, le volet laisse la place à l'accueil habituel.
  await page.setViewportSize({ width: 820, height: 1180 })
  await titles.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Effacer la recherche' }).click()
  await page.waitForTimeout(400)
  await p.shot('portrait-ipad-table')
  assert.deepEqual(p.errors, [])
})

for (const look of ['rail', 'fashion']) {
  for (const [device, width, height] of [['ipad', 1180, 820], ['iphone', 874, 402]]) {
    test(`${device} en paysage, ${look} : tout tient dans l’écran`, async () => {
      const p = await app.phone(), { page } = p
      await page.setViewportSize({ width, height })
      await app.open(page, { recipes })
      await page.evaluate(l => localStorage.setItem('recettes.look', JSON.stringify(l)), look)
      await page.reload()
      await page.locator('.rail').waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0)
      for (const name of ['Recette suivante', 'Recette précédente']) assert.ok(await inside(page.getByRole('button', { name })), name)
      assert.ok(await inside(page.getByRole('link', { name: '+ Importer' })))
      await page.getByRole('button', { name: 'Recette suivante' }).click()
      await page.getByText('2 sur 4').waitFor()
      await page.waitForTimeout(500)
      await p.shot(`paysage-${device}-${look}`)
      await page.locator('[data-front=true] .block').click()
      await page.getByRole('dialog').getByRole('link', { name: 'Voir la recette' }).waitFor()
      await page.waitForTimeout(800)
      assert.ok(await inside(page.getByRole('dialog').getByRole('link', { name: 'Cuisiner' })))
      await p.shot(`paysage-${device}-${look}-carte`)
      assert.deepEqual(p.errors, [])
    })
  }
}

test('Accueil et Menus restent visibles au-dessus de la recherche sur téléphone et tablette', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes })
  const nav = page.getByRole('navigation', { name: 'Navigation du livre' })
  for (const [width, height] of [[360, 640], [874, 402], [1180, 820]]) {
    await page.setViewportSize({ width, height })
    const search = await page.getByLabel('Rechercher', { exact: true }).boundingBox()
    for (const name of ['Accueil', 'Menus']) {
      const link = nav.getByRole('link', { name })
      assert.ok(await inside(link), name)
      const box = await link.boundingBox()
      assert.ok(box.y + box.height <= search.y, name)
    }
    await p.shot('navigation-' + width)
  }
  await p.context.close()
})
