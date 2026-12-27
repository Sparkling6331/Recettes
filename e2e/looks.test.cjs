const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

test('toucher une carte la retourne, et la refermer rend la main', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes })
  await page.evaluate(() => scrollTo(0, 200))
  assert.equal(await page.evaluate(() => innerWidth), 390)
  const moved = await page.locator('.plate g').evaluateAll(all => all.filter(g => getComputedStyle(g).transform.startsWith('matrix3d')).length)
  assert.equal(moved, 0, 'le relief ne déplace pas les garnitures')
  await page.locator('.block', { hasText: 'Ratatouille' }).tap()
  const peek = page.getByRole('dialog')
  await peek.getByRole('button', { name: 'Une personne de plus' }).tap()
  assert.equal(await peek.getByLabel('Personnes', { exact: true }).innerText(), '5')
  await page.waitForTimeout(800)
  await p.shot('carte-retournee')
  await peek.getByRole('button', { name: 'Fermer' }).tap()
  await peek.waitFor({ state: 'detached' })
  await page.locator('.block', { hasText: 'Mousse' }).tap()
  await page.keyboard.press('Escape')
  await peek.waitFor({ state: 'detached' })
  await page.locator('.block', { hasText: 'Ratatouille' }).tap()
  await peek.getByRole('link', { name: 'Cuisiner' }).tap()
  await page.waitForURL(/cuisine\/rata\?p=5/)
  await page.locator('.cook-nav').waitFor()
  await page.goBack()
  await page.locator('.block').first().waitFor()
  assert.equal(await peek.count(), 0)
  assert.deepEqual(p.errors, [])
})

for (const [name, look] of [['Le présentoir', 'rail'], ['Fashion', 'fashion']]) test(`${name} : choisi dans les réglages, balayé, gardé au redémarrage`, async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes, route: '/reglages' })
  await page.getByRole('radio', { name }).tap()
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('fashion')), look === 'fashion')
  await p.shot(`reglages-${look}`)
  await page.goto(`${app.site}#/`)
  await page.reload()
  await page.getByText(`1 sur ${recipes.length}`).waitFor()
  await p.shot(`accueil-${look}`)
  await page.getByRole('button', { name: 'Recette suivante' }).tap()
  await page.getByText(`2 sur ${recipes.length}`).waitFor()
  await page.waitForTimeout(500)
  const title = await page.locator('.block h2').nth(1).innerText()
  await page.locator('.block').nth(1).tap()
  await page.getByRole('dialog').getByRole('heading', { name: title }).waitFor()
  await page.getByRole('link', { name: 'Voir la recette' }).tap()
  await page.getByRole('heading', { name: title, level: 1 }).waitFor()
  await page.goBack()
  await page.getByText(`2 sur ${recipes.length}`).waitFor()
  await page.getByLabel('Rechercher').fill('tomate')
  await page.getByText('1 sur 1').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(p.errors, [])
})

test('présentoir et Fashion tiennent dans l’écran, sans défilement inutile', async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes })
  for (const look of ['rail', 'fashion']) {
    await page.evaluate(l => localStorage.setItem('recettes.look', JSON.stringify(l)), look)
    for (const [width, height] of [[390, 780], [402, 720], [420, 912], [744, 1133], [1180, 820]]) {
      await page.setViewportSize({ width, height })
      await page.reload()
      await page.getByText(`1 sur ${recipes.length}`).waitFor()
      const seen = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect()
        return { page: document.documentElement.scrollHeight, steps: box('.rail-steps').bottom, card: Math.round(box('.rail li').height), out: box('.block .meta').bottom > box('.block .top').bottom, crossed: box('.rail-steps button:last-child').right > box('.fab').left && box('.rail-steps button').left < box('.fab').right }
      })
      assert.equal(seen.page, height, `${look} ${width} × ${height}`)
      assert.ok(seen.steps <= height && seen.card >= 300 && !seen.crossed && !seen.out, JSON.stringify(seen))
      if (width === 744 || height === 720) await p.shot(`${look}-${width}`)
    }
  }
  assert.deepEqual(p.errors, [])
})
