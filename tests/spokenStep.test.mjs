import test from 'node:test'
import assert from 'node:assert/strict'
import recipes from './fixtures/recipes.json' with {type:'json'}
import { scaled } from '../src/quantities.ts'
import { spokenStep } from '../src/spokenStep.ts'

test('lecture adaptée aux portions, affichage intact', () => {
  const segments = scaled(recipes[0],2).steps[1]
  assert.equal(spokenStep(segments),'Fais fondre un oignon et une gousse et demie d’ail dans une cuillère à soupe d’huile d’olive, à feu doux.')
  assert.equal(segments[5].qty,'1 c. à s. d’huile d’olive')
  assert.match(spokenStep(scaled(recipes[0],4).steps[1]), /2 cuillères à soupe/)
})

test('mesures écrites dans les étapes et variantes typographiques', () => {
  for (const [source, expected] of [
    ['1 c. à s.', 'une cuillère à soupe'],
    ['1 c. à c. de sel', 'une cuillère à café de sel'],
    ['1 càs de miel', 'une cuillère à soupe de miel'],
    ['1 cuil. à soupe', 'une cuillère à soupe'],
    ['½ c. à c.', 'une demi-cuillère à café'],
    ['1/2 citron', 'un demi-citron'],
    ['¼ d’heure', 'un quart d’heure'],
    ['¾ c. à s.', 'trois quarts de cuillère à soupe'],
    ['2 ½ c. à s.', '2 cuillères à soupe et demie'],
    ['1,5 kg de farine', 'un kilogramme et demi de farine'],
    ['1 pincée, 1 tranche, 1 botte et 1 feuille', 'une pincée, une tranche, une botte et une feuille'],
    ['1 sachet, 1 œuf, 1 tomate, 1 gousse', 'un sachet, un œuf, une tomate, une gousse'],
    ['250g, 25 cl et 1 L', '250 grammes, 25 centilitres et un litre'],
    ['Cuire 1 h 05 à 180 °C.', 'Cuire une heure 5 minutes à 180 degrés Celsius.'],
    ['Laisser 1 min puis 10 s.', 'Laisser une minute puis 10 secondes.'],
    ['Une autre fois, dans un saladier, une courge et une carotte.', 'Une autre fois, dans un saladier, une courge et une carotte.'],
  ]) assert.equal(spokenStep([source]),expected,source)
})

import { pronounce, voiceId } from '../src/pronunciation.ts'
test('dictionnaire familial, mots entiers, accents, expression prioritaire et une seule passe',()=>{
  const rules = [{term:'sel',reading:'poivre'},{term:'poivre',reading:'poiv-re'},
    {term:'gros sel',reading:'gros sèl'},{term:'œuf',reading:''},{term:"d'ail",reading:'d’aye'}]
  assert.equal(pronounce('Sel, dessaler, GROS  SEL et œuf, d’ail.',rules),'poivre, dessaler, gros sèl et œuf, d’aye.')
  assert.equal(voiceId(" D'ail "),voiceId('d’ail'))
  assert.equal(pronounce('pâte et pate',[{term:'pâte',reading:'pâ-te'}]),'pâ-te et pate')
})
