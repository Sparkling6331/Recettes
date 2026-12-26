/** Sans accents ni majuscules, pour comparer des textes saisis. */
export const normalize = (text: string): string =>
  text.trim().toLowerCase().replace(/œ/g, 'oe').replace(/[’]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '')
