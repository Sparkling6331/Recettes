import { normalize } from './text.ts'
import { TINTS, tint } from './tint.ts'

/** Les plats dessinés, en deux couches : le fond de l'assiette et ce qui est posé dessus. Du SVG écrit ici, jamais du texte saisi. */
export type Dish = [base: string, top: string]

const at = (n: number) => n.toFixed(1)
const ring = (n: number, r: number, draw: (x: number, y: number, i: number, angle: number) => string, from = 0) =>
  Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI + from; return draw(50 + r * Math.cos(a), 50 + r * Math.sin(a), i, a * 180 / Math.PI) }).join('')
/** Une forme ronde, éclairée d'en haut à gauche. */
const ball = (x: number, y: number, r: number, color: string, more = '') =>
  `<circle cx="${at(x)}" cy="${at(y)}" r="${r}" fill="${color}" ${more}/><circle cx="${at(x)}" cy="${at(y)}" r="${r}" fill="url(#light)"/>`
const leaf = (x: number, y: number, angle: number, color = '#2f8a3e') =>
  `<g transform="translate(${at(x)} ${at(y)}) rotate(${angle})"><path d="M-8 0Q0-7 8 0Q0 7-8 0" fill="${color}"/><path d="M-7 0H7" stroke="#fff5" stroke-width=".8"/></g>`
const cream = (path: string, color: string, width = 4) => `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`
const place = (x: number, y: number, angle: number, inside: string) => `<g transform="translate(${at(x)} ${at(y)}) rotate(${at(angle)})">${inside}</g>`
const slice = (r: number, colors: string[]) => (x: number, y: number, i: number) => ball(x, y, r, colors[i % 3], 'stroke="#fff8"')
const meringue = (x: number, y: number, i = 0) => place(x, y, i * 47,
  '<path d="M-7.500 2C-8-5-2-8 3-7.500 9-6 9 4 3 7S-7 7-7.500 2" fill="#fff9ee"/>' + cream('M-4 3C-4-3 2-4 3 0S-1 4-1 1', '#dba262', 1.7) + cream('M-5 5C-1 8 5 7 7 1', '#e7d3b4', 1.6))
const berry = (color: string) => (x: number, y: number, _: number, a: number) => place(x, y, a + 90, `<path d="M0-9C8-9 8 3 0 9C-8 3-8-9 0-9" fill="${color}"/><circle cx="-2" cy="-3" r="1.600" fill="#ff8d92"/>`)
const tomato = (x: number, y: number) => ball(x, y, 12.5, '#dd3524') + place(x, y, 0, ring(4, 5, (a, b) => `<circle cx="${at(a - 50)}" cy="${at(b - 50)}" r="2.400" fill="#f9a08d"/>`))
const crust = (inside: string) => ball(50, 50, 37, '#c98a3c') + ball(50, 50, 32, inside)

const DISHES = {
  meringue: [crust('#ffdf4d'), ring(12, 24, meringue) + ring(7, 12, meringue, .3) + meringue(50, 50)],
  strawberry: [crust('#ffeeb8'), ring(10, 23, berry('#e0263a')) + ring(5, 9, berry('#c91a30')) + leaf(50, 50, -20)],
  cherry: [crust('#f6d793'), ring(10, 24, (x, y) => ball(x, y, 6, '#9c1230')) + ring(5, 11, (x, y) => ball(x, y, 6, '#b3173a'), .4)],
  green: [ball(50, 50, 35, '#7dbb42') + cream('M30 56c8-18 18 10 28-6s10-10 13-4', '#f6ffe4'), ring(9, 18, (x, y) => ball(x, y, 4.2, '#4f9a2c')) + leaf(50, 46, -40, '#1f7a45') + leaf(57, 52, 30, '#1f7a45')],
  soup: [ball(50, 50, 35, '#ef7d1a') + cream('M32 52c2-22 36-22 36 0s-28 18-28 2 18-12 18 0-9 8-9 2', '#fff3dc'), ring(7, 24, (x, y, _, a) => place(x, y, a + 40, '<ellipse rx="4" ry="2.200" fill="#5d7a35"/>')) + leaf(52, 48, -35)],
  crepe: [ball(50, 52, 36, '#c98a35') + ball(50, 51, 34, '#e8b45c') + ball(50, 50, 31, '#f3c876'), cream('M20 50c10 8 14-6 24 2s10 18 18 6 10 2 16-6', '#a5561a') + '<path d="m43 40 12-3 4 11-12 3z" fill="#fff0a6"/><path d="m47 51 12-3 0 4-12 3z" fill="#e6cc62"/>'],
  chocolate: [ball(50, 50, 35, '#4a2413') + ring(9, 22, (x, y) => ball(x, y, 9, '#6b371d')), ball(50, 50, 15, '#7d4526') + ball(48, 47, 8, '#91552f') + ring(11, 17, (x, y, i) => place(x, y, i * 67, `<rect x="-4" y="-1" width="${6 + i % 3 * 2}" height="2" rx="1" fill="${i % 2 ? '#2c120a' : '#e9d3bd'}"/>`))],
  pasta: [ball(50, 50, 33, '#e9b949') + [28, 23, 18, 13].map((r, i) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${i % 2 ? '#f7d579' : '#d29a2c'}" stroke-width="3" stroke-dasharray="${r * 2.2} 3"/>`).join('') + '<path d="M34 46c6-14 28-12 32 0s-4 18-16 18-20-8-16-18" fill="#c8321c"/>', ball(42, 48, 8.5, '#7a3d20') + ball(57, 45, 8.5, '#86461f') + ball(51, 59, 8, '#7a3d20') + leaf(50, 49, -30) + leaf(60, 56, 50)],
  salad: [ring(8, 23, (x, y, i) => (i % 2 ? ball(x, y, 12, '#fdfcf4') : tomato(x, y))), tomato(50, 50) + leaf(44, 45, -40) + leaf(56, 46, 30) + leaf(50, 57, 90) + leaf(31, 60, 20) + leaf(69, 34, -20)],
  vegetables: [ball(50, 50, 34, '#b5381c') + ring(15, 26, slice(8.5, ['#e2543a', '#7fb04a', '#5b2a5c'])), ring(8, 12.5, slice(7.5, ['#7fb04a', '#e2543a', '#f0b840'])) + leaf(50, 50, -30) + leaf(55, 46, 40)],
} satisfies Record<string, Dish>

/** Le premier motif reconnu dans le titre l'emporte. */
const WORDS: [RegExp, keyof typeof DISHES][] = [
  [/meringu/, 'meringue'], [/\bfraise/, 'strawberry'], [/cerise|clafoutis|framboise/, 'cherry'],
  [/(soupe|veloute|potage|gaspacho|creme).*(pois|courgette|brocoli|cresson|epinard|poireau)/, 'green'], [/soupe|veloute|potage|gaspacho|minestrone/, 'soup'],
  [/crepe|pancake|blini/, 'crepe'], [/chocolat|cacao|brownie/, 'chocolate'],
  [/spaghetti|tagliatelle|linguine|bolognaise|boulette/, 'pasta'], [/mozzarella|burrata|caprese/, 'salad'], [/ratatouille|\btian\b|legume/, 'vegetables'],
]

export function dishName(title: string): keyof typeof DISHES | null {
  const text = normalize(title)
  return WORDS.find(([words]) => words.test(text))?.[1] ?? null
}

/** Sans plat reconnu, une assiette neutre aux couleurs de la recette. */
export function dish(id: string, title: string): Dish {
  const name = dishName(title)
  if (name) return DISHES[name]
  const own = TINTS.findIndex(t => t.bg === tint(id).bg)
  const [food, sauce, herb] = [3, 4, 7].map(n => TINTS[(own + n) % TINTS.length].bg)
  return [ball(50, 50, 34, food), cream('M32 52c4-24 40-22 36 0s-30 16-24 1 22-6 12 2', sauce, 5) + ball(63, 36, 4, herb) + ball(36, 66, 3.5, herb) + leaf(58, 63, 35)]
}
