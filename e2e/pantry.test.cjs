const { test } = require('node:test')
const assert = require('node:assert/strict')
const {start,recipes} = require('./helpers.cjs')

test('lecture locale d’un ticket, correction et ajout groupé', async t => {
  const app = await start()
  t.after(() => app.stop())
  const p = await app.phone({serviceWorkers:"allow"}), {page} = p
  await app.open(page,{recipes,route:'/menus'})
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await page.reload()
  await page.waitForLoadState("networkidle")
  await p.context.setOffline(true)
  await page.getByText(/^Garde-manger/).click()
  const pantry = page.locator('.pantry')
  await p.shot('ajout-rapide')
  const ticket = await page.evaluate(()=>{
    const canvas = document.createElement('canvas')
    canvas.width=900
    canvas.height=340
    const ctx = canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,900,340)
    ctx.fillStyle='black'
    ctx.font='48px monospace'
    ;['FARINE 500 G','LAIT 1 L','TOTAL 3,50'].forEach((line,i)=>ctx.fillText(line,50,90+i*90))
    return canvas.toDataURL().split(',')[1]
  })
  const outgoing=[]
  page.on('request',r=>{if(r.method()!=='GET'||new URL(r.url()).origin!==new URL(app.site).origin) outgoing.push(r.url())})
  await page.getByLabel('Choisir une photo').setInputFiles({name:'ticket.png',mimeType:'image/png',buffer:Buffer.from(ticket,'base64')})
  await pantry.getByText(/À vérifier · 2/).waitFor({timeout:30000}).catch(async e=>{console.error(await pantry.innerText());throw e})
  assert.equal(await pantry.getByText('En réserve',{exact:true}).count(),0)
  assert.deepEqual(outgoing,[])
  await p.shot('ticket-lu')
  await pantry.getByRole('button',{name:/Écarter lait/i}).click()
  await pantry.locator('.pantry-line summary').first().click()
  await pantry.getByLabel('Quantité').fill('750')
  await pantry.getByText('Ajouter aux réserves').click()
  await pantry.locator('strong').filter({hasText:'farine · 750 g'}).waitFor()
  await pantry.getByLabel('Produit',{exact:true}).fill('6 oe')
  await pantry.getByRole('button',{name:/^œufs?$/i}).first().click()
  await pantry.getByText('Ajouter aux réserves').click()
  await pantry.locator('strong').filter({hasText:/œufs? · 6/i}).waitFor()
  await p.context.setOffline(false)
  await page.reload()
  await page.getByText(/^Garde-manger · 2/).click()
  assert.equal(await pantry.locator('strong').count(),2)
  assert.deepEqual(p.errors,[])
})

test('plusieurs articles saisis et rangement corrigé avant un seul enregistrement', async t => {
  const app = await start()
  t.after(() => app.stop())
  const {page} = await app.phone()
  await app.open(page, {recipes,route:'/menus'})
  await page.getByText(/^Garde-manger/).click()
  const pantry = page.locator('.pantry')
  await pantry.getByLabel('Produit',{exact:true}).fill('2 courgettes, 0,5 kg de sucre\nLait 1 L')
  await pantry.getByText('À vérifier · 3').waitFor()
  await pantry.locator('.pantry-line summary').first().click()
  await pantry.locator('details[open]').getByLabel('Rangement').selectOption({label:'Congélateur'})
  await pantry.getByText('Ajouter aux réserves').click()
  await page.getByText(/^Garde-manger · 3/).waitFor()
  assert.match(await pantry.innerText(),/courgettes · 2 · Congélateur/)
})
