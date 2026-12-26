const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

async function swipe(page, from, to) {
  const cdp = await page.context().newCDPSession(page)
  const at = x => [{ x, y: 300 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) })
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + (to - from) * i / 6) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test('cuisiner pour 8 : balayer, minuter, changer d’étape, terminer', async () => {
  const p = await app.phone(), { page } = p
  await page.clock.install()
  await app.open(page, { recipes, route: '/r/rata' })
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Une personne de plus' }).click()
  await page.evaluate(() => scrollTo(0, 900))
  await page.getByRole('link', { name: 'Cuisiner' }).click()
  await page.getByRole('heading', { name: 'Étape 1 sur 4' }).waitFor()
  assert.match(await page.locator('.big').innerText(), /4\saubergines, 6\scourgettes et 4\spoivrons rouges/)
  assert.equal(await page.evaluate(() => scrollY), 0)
  await page.getByRole('button', { name: /aubergines/ }).click()
  assert.equal(await page.getByRole('button', { name: /aubergines/ }).getAttribute('aria-pressed'), 'true')
  await page.getByText(/^Ensuite Fais fondre 4.oignons/).waitFor()
  await page.waitForTimeout(700) // Le navigateur ignore les gestes pendant le passage d'un écran à l'autre.

  await swipe(page, 320, 60)
  await page.getByRole('heading', { name: 'Étape 2 sur 4' }).waitFor()
  await swipe(page, 60, 320)
  await page.getByRole('heading', { name: 'Étape 1 sur 4' }).waitFor()
  await swipe(page, 60, 320)
  assert.equal(await page.getByRole('heading', { name: 'Étape 1 sur 4' }).count(), 1)
  assert.equal(await page.locator('.step').evaluate(el => el.style.transform), '')
  await page.getByRole('button', { name: 'Suivant' }).click()

  await page.getByRole('button', { name: /Lancer le minuteur, 10:00/ }).click()
  await page.clock.fastForward(60_000)
  await page.getByRole('button', { name: /pause, 9:00/ }).waitFor()
  assert.equal(await page.locator('.timer-bar').count(), 0)
  await p.shot('cuisine')
  await page.getByRole('button', { name: 'Suivant' }).click()
  await page.locator('.timer-bar').getByText('Ratatouille confite, étape 2').waitFor()
  await p.shot('cuisine-autre-etape')

  await page.reload()
  await page.getByRole('heading', { name: 'Étape 3 sur 4' }).waitFor()
  await page.clock.fastForward(9 * 60_000 + 1000)
  await page.getByText('Minuteur terminé : Ratatouille confite, étape 2').waitFor()
  await page.locator('.timer-bar').getByText('Terminé', { exact: true }).waitFor()
  await page.locator('.timer-bar a').click()
  await page.getByRole('heading', { name: 'Étape 2 sur 4' }).waitFor()
  await page.getByRole('button', { name: /Remettre le minuteur à zéro/ }).click()
  await page.getByRole('button', { name: /Lancer le minuteur, 10:00/ }).waitFor()

  await page.getByRole('button', { name: 'Suivant' }).click()
  await page.getByRole('button', { name: 'Suivant' }).click()
  await page.getByRole('button', { name: 'Terminer' }).click()
  await page.getByText('Bon appétit !').waitFor()
  await page.getByRole('heading', { name: 'Ratatouille confite' }).waitFor()
  assert.equal(await page.locator('.pax output').innerText(), '8')
  assert.deepEqual(p.errors, [])
})
