/** Sans accents ni majuscules, pour comparer des textes saisis. */
export const normalize = (text: string): string =>
  text.trim().toLowerCase().replace(/œ/g, 'oe').replace(/[’]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Empêche une ligne de se couper entre un nombre et son unité, ou avant « : », « ? », « ! ». */
export const unbroken = (text: string): string =>
  text.replace(/(\d|½|¼|¾) (?=\S)/g, '$1\u00a0').replace(/c\. à ([cs])\./g, 'c.\u00a0à\u00a0$1.').replace(/« /g, '«\u00a0').replace(/ (?=[»:;!?])/g, '\u00a0')
