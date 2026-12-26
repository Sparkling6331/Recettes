const { test, before, after } = require('node:test')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

test('sur Safari, une animation qui ne finit pas ne bloque aucun bouton', async () => {
  const { page, context } = await app.phone()
  await context.route('**/version.json*', route => route.fulfill({ json: { version: '99.0.0' } }))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vendor', { get: () => 'Apple Computer, Inc.' })
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = '::view-transition-new(root) { animation: pop 1s infinite !important; }'
      document.body.append(style)
    })
  })
  await app.open(page, { recipes })
  await page.getByRole('link', { name: 'Réglages' }).tap()
  await page.getByRole('heading', { name: 'Réglages' }).waitFor()
  await page.waitForTimeout(600)
  // Un vrai appui touche ce qui est au-dessus : la couche d'une transition recouvrirait tout.
  const box = await page.getByRole('button', { name: 'Retour' }).boundingBox()
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await page.getByRole('heading', { name: 'Recettes' }).waitFor()
  await page.waitForTimeout(600)
  const update = await page.getByRole('button', { name: 'Mettre à jour' }).boundingBox()
  await Promise.all([page.waitForEvent('load'), page.touchscreen.tap(update.x + update.width / 2, update.y + update.height / 2)])
  await context.close()
})
