import test from 'node:test'
import assert from 'node:assert/strict'
import { productLine, readTicket, splitProducts, completeName, suggestNames } from '../src/pantry.ts'

test('tickets avec prix, unités et totaux',()=>{
  const texts = readTicket('FARINE 500 G   1,29 €\nLAIT 1L 2.50\nTOTAL 3,79\nTVA 0.28\nCB Visa\n123456789')
  assert.deepEqual(texts,['farine 500 g','lait 1l'])
  const rows = texts.map(x=>productLine(x))
  assert.deepEqual(rows.map(x=>[x.name,x.qty,x.unit,x.place]),[['farine',500,'g','Placard'],['lait',1,'l','Réfrigérateur']])
})

test('liste libre, décimales et rangement habituel',()=>{
  const list = splitProducts('6 œufs, 0,5 kg de sucre; riz\n1 l de lait').map(x=>productLine(x))
  assert.deepEqual(list.map(i=>[i.name,i.qty,i.unit]),[['œufs',6,''],['sucre',0.5,'kg'],['riz',null,''],['lait',1,'l']])
  assert.equal(productLine('500 g'),null)
  assert.equal(productLine('2 poulets',[{name:'poulet',place:'Congélateur'}]).place,'Congélateur')
})

test('compléter un produit en conservant la quantité et sans répéter les suggestions',()=>{
  assert.equal(completeName('500 g','farine'),'500 g farine')
  assert.equal(completeName('2 kg de to','tomates'),'2 kg tomates')
  assert.deepEqual(suggestNames(['Œufs','oeuf','lait'],'6 oe'),['Œufs'])
  assert.deepEqual(suggestNames(['Farine'],'500 g'),['Farine'])
})
