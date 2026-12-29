const assert = require('node:assert/strict')
// Sert la version construite et ouvre un téléphone. Playwright vient de la machine, pas des dépendances.
const { chromium } = require('playwright')
const { mkdirSync } = require('node:fs')
const path = require('node:path')

const SCRIPT = { url: 'https://script.google.com/macros/s/ESSAI/exec', code: 'code-essai' }
const captures = path.join(__dirname, 'captures')

async function start() {
  const { preview } = await import('vite')
  const { loadScript, memoryList, memoryStore } = await import('../tests/helpers/script.mjs')
  const server = await preview({ preview: { port: 0 }, logLevel: 'silent' })
  const site = server.resolvedUrls.local[0]
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  mkdirSync(captures, { recursive: true })

  /** Un téléphone neuf, relié (ou non) au vrai code du script sur un Drive en mémoire. */
  async function phone({ store = memoryStore(), list = memoryList(), serviceWorkers = 'block' } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers, permissions: ['clipboard-read', 'clipboard-write'] })
    const handle = loadScript(), env = { code: SCRIPT.code, homeCode: 'code-maison', store, list, lock: f => f() }
    /** Ce que Home Assistant demande au script. */
    const house = (action, ids) => handle({ code: env.homeCode, action, ids }, env)
    const serveScript = () => context.route('https://script.google.com/**', route => route.fulfill({
      headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
      body: JSON.stringify(handle(JSON.parse(route.request().postData()), env)),
    }))
    await serveScript()
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    /** Capture l'écran, qui ne doit jamais être plus large que l'appareil. */
    const shot = async name => {
      assert.equal(await page.evaluate(() => innerWidth), page.viewportSize().width, `${name} : la page déborde en largeur`)
      return page.screenshot({ path: path.join(captures, `${name}.png`) })
    }
    return { context, page, store, house, errors, shot, serveScript }
  }
  /** Remplit la base de l'appareil, puis ouvre l'app sur `route`. */
  async function open(page, { recipes = [], route = '/' } = {}) {
    await page.goto(site)
    await page.locator('h1').waitFor()
    if (recipes.length) await page.evaluate(rows => new Promise((resolve, reject) => {
      const req = indexedDB.open('Recettes')
      req.onsuccess = () => {
        const tx = req.result.transaction('recipes', 'readwrite')
        for (const r of rows) tx.objectStore('recipes').put(r)
        tx.oncomplete = () => { req.result.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    }), recipes)
    await page.goto(`${site}#${route}`)
    await page.reload()
    await page.locator('h1').first().waitFor()
  }
  return { site, browser, phone, open, stop: async () => { await browser.close(); await server.close() } }
}

const recipes = require('../tests/fixtures/recipes.json')

module.exports = { start, SCRIPT, recipes }
