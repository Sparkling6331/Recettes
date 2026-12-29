const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { start, recipes } = require('./helpers.cjs')

let app
before(async () => { app = await start() })
after(() => app.stop())

const dark = page => page.evaluate(() => document.documentElement.classList.contains('dark'))
const bar = page => page.evaluate(() => document.querySelector('meta[name=theme-color]').content)

/** Les textes trop peu contrastés avec leur fond. Un fond en dégradé ou en image est ignoré. */
const faint = page => page.evaluate(() => {
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const over = colors => { ctx.clearRect(0, 0, 1, 1); for (const c of colors) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1) } return [...ctx.getImageData(0, 0, 1, 1).data] }
  const light = ([r, g, b]) => { const f = c => ((c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b) }
  const found = []
  for (const el of document.querySelectorAll('body *')) {
    const field = el.matches('input:not([type=radio],[type=file],[type=checkbox]), textarea, select')
    if (!field && ![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue
    if (el.closest('script, svg, .plate, [aria-hidden=true]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const layers = []
    let skip = false
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (Number(s.opacity) < 1 || (s.backgroundImage !== 'none' && !e.matches('select'))) { skip = true; break }
      // Le fond d'une carte en relief est une couche à part.
      layers.unshift(e.matches('.block') ? getComputedStyle(e.querySelector('.top')).backgroundColor : s.backgroundColor)
      if (e.matches('dialog')) break
    }
    if (skip) continue
    const s = getComputedStyle(el), back = over(layers), text = over([...layers, s.color])
    const [hi, lo] = [light(back), light(text)].sort((a, b) => b - a), ratio = (hi + .05) / (lo + .05)
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && s.fontWeight >= 700)
    if (ratio < (large ? 3 : 4.5)) found.push(`${el.tagName}.${el.className} « ${(el.value || el.textContent).slice(0, 30)} » ${ratio.toFixed(2)}`)
  }
  return found
})

test('automatique suit l’appareil ; clair et sombre s’imposent et restent', async () => {
  const p = await app.phone(), { page } = p
  await page.emulateMedia({ colorScheme: 'light' })
  await app.open(page, { recipes, route: '/reglages' })
  assert.equal(await page.getByRole('radio', { name: 'Automatique' }).isChecked(), true)
  assert.equal(await dark(page), false)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'))
  assert.equal(await bar(page), '#111814')
  await page.getByRole('radio', { name: 'Clair' }).tap()
  assert.equal(await dark(page), false)
  assert.equal(await bar(page), '#fffdf6')
  await page.reload()
  await page.locator('h1').waitFor()
  assert.equal(await dark(page), false)
  await page.getByRole('radio', { name: 'Sombre' }).tap()
  await page.emulateMedia({ colorScheme: 'light' })
  assert.equal(await dark(page), true)
  // Sans l'app : la page est déjà sombre avant que son code ne se charge.
  await page.route('**/assets/*.js', r => r.abort())
  await page.reload()
  assert.equal(await dark(page), true)
  assert.deepEqual(p.errors.filter(e => !/ERR_FAILED/.test(e)), [])
})

for (const theme of ['light', 'dark']) for (const look of ['table', 'rail', 'fashion']) test(`${theme}, ${look} : tous les textes se lisent`, async () => {
  const p = await app.phone(), { page } = p
  await app.open(page, { recipes })
  await page.evaluate(([t, l]) => { localStorage.setItem('recettes.theme', JSON.stringify(t)); localStorage.setItem('recettes.look', JSON.stringify(l)) }, [theme, look])
  await page.reload()
  const all = []
  const check = async name => {
    await page.waitForTimeout(450)
    all.push(...(await faint(page)).map(f => `${name} : ${f}`))
    if (theme === 'dark') await p.shot(`sombre-${look}-${name}`)
  }
  await page.locator('.block').first().waitFor()
  await check('accueil')
  await page.locator('.block').first().tap()
  await page.waitForTimeout(500)
  await check('carte')
  await page.getByRole('button', { name: 'Fermer' }).tap()
  for (const [name, route] of [['reglages', '/reglages'], ['importer', '/importer'], ['cuisine', '/cuisine/rata?p=4&e=1'], ['edition', '/modifier/rata'], ...recipes.map(r => [`fiche-${r.id}`, `/r/${r.id}`])]) {
    await page.goto(`${app.site}#${route}`)
    await check(name)
  }
  // La saisie d'une note ne s'ouvre qu'à la demande.
  await page.getByRole('button', { name: '+ Note' }).first().tap()
  await page.getByLabel('Ta note').fill('Dix minutes de plus au four.')
  await check('note')
  assert.deepEqual(all, [])
  assert.deepEqual(p.errors, [])
})
