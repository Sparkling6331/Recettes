// Sert la version construite et ouvre un téléphone. Playwright vient de la machine, pas des dépendances.
const { chromium } = require('playwright')
const { mkdirSync } = require('node:fs')
const path = require('node:path')

const SCRIPT = { url: 'https://script.google.com/macros/s/ESSAI/exec', code: 'code-essai' }
const captures = path.join(__dirname, 'captures')

async function start() {
  const { preview } = await import('vite')
  const { loadScript, memoryStore } = await import('../tests/helpers/script.mjs')
  const server = await preview({ preview: { port: 0 }, logLevel: 'silent' })
  const site = server.resolvedUrls.local[0]
  const browser = await chromium.launch()
  mkdirSync(captures, { recursive: true })

  /** Un téléphone neuf, relié (ou non) au vrai code du script sur un Drive en mémoire. */
  async function phone({ store = memoryStore(), serviceWorkers = 'block' } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers, permissions: ['clipboard-read', 'clipboard-write'] })
    const handle = loadScript()
    await context.route('https://script.google.com/**', route => route.fulfill({
      headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
      body: JSON.stringify(handle(JSON.parse(route.request().postData()), { code: SCRIPT.code, store, lock: f => f() })),
    }))
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    const shot = name => page.screenshot({ path: path.join(captures, `${name}.png`) })
    return { context, page, store, errors, shot }
  }
  return { site, browser, phone, stop: async () => { await browser.close(); await server.close() } }
}

module.exports = { start, SCRIPT }
