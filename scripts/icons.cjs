// Refait les icônes PNG depuis public/icons/icon.svg : node scripts/icons.cjs
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const dir = `${__dirname}/../public/icons`
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw}</style>${readFileSync(`${dir}/icon.svg`, 'utf8')}`)
    await page.screenshot({ path: `${dir}/icon-${size}.png` })
  }
  await browser.close()
})()
