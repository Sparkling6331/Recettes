import { useSyncExternalStore } from 'react'

/** Ce qui ne concerne que cet appareil : prénom, et pour chaque recette le nombre de personnes et les ingrédients cochés. */
export interface View { servings: number | null; checked: string[] }

const NAME = 'recettes.name', VIEWS = 'recettes.views', KEPT = 30

function read<T>(key: string, otherwise: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? otherwise } catch { return otherwise }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Stockage plein : ce confort est perdu, pas les recettes. */ }
}

export const getName = () => read(NAME, '')
export const setName = (name: string) => write(NAME, name.trim())

/** L'affichage des recettes : cartes à faire défiler, une grande carte à la fois, ou le défilé, qui habille aussi toute l'app. */
export const LOOKS = ['table', 'rail', 'fashion'] as const
export type Look = typeof LOOKS[number]
const LOOK = 'recettes.look'
const lookListeners = new Set<() => void>()

export function getLook(): Look {
  const saved = read<Look>(LOOK, 'table')
  return LOOKS.includes(saved) ? saved : 'table'
}
export function setLook(look: Look) {
  write(LOOK, look)
  dress()
  lookListeners.forEach(fn => fn())
}
export function useLook(): Look {
  return useSyncExternalStore(fn => { lookListeners.add(fn); return () => { lookListeners.delete(fn) } }, getLook)
}

let fashionFontLoaded = false
/** Charge Bodoni Moda à la demande (mode Fashion et aperçu dans Réglages) pour alléger le démarrage. */
export function ensureFashionFont() {
  if (fashionFontLoaded) return
  fashionFontLoaded = true
  void import('@fontsource-variable/bodoni-moda')
}

/** `auto` suit le réglage du téléphone. `index.html` relit cette clé avant le premier affichage, pour éviter un éclair blanc. */
export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = typeof THEMES[number]
const THEME = 'recettes.theme'
export function getTheme(): Theme {
  const saved = read<Theme>(THEME, 'auto')
  return THEMES.includes(saved) ? saved : 'auto'
}
export function setTheme(theme: Theme) {
  write(THEME, theme)
  dress()
}

const night = () => matchMedia('(prefers-color-scheme: dark)')
/** Pose le style et le thème sur toute la page, y compris la barre d'état du téléphone. */
export function dress() {
  const page = document.documentElement, theme = getTheme(), fashion = getLook() === 'fashion'
  if (fashion) ensureFashionFont()
  page.classList.toggle('fashion', fashion)
  page.classList.toggle('dark', theme === 'dark' || (theme === 'auto' && night().matches))
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(page).getPropertyValue('--bg').trim())
}
export function startTheme() {
  dress()
  night().addEventListener('change', dress)
}

type Entry = [string, View]
export const getView = (id: string): View => read<Entry[]>(VIEWS, []).find(([key]) => key === id)?.[1] ?? { servings: null, checked: [] }
export const setView = (id: string, view: View) =>
  write(VIEWS, [[id, view], ...read<Entry[]>(VIEWS, []).filter(([key]) => key !== id)].slice(0, KEPT))

/** Les notes commencées et pas encore enregistrées. `editing` : la note modifiée, ou '' pour une nouvelle. */
export interface PendingNote { editing: string; text: string }
const NOTES = 'recettes.pendingNotes'
export const getPendingNote = (key: string): PendingNote | null => read<Record<string, PendingNote>>(NOTES, {})[key] ?? null
export function setPendingNote(key: string, note: PendingNote | null) {
  const all = read<Record<string, PendingNote>>(NOTES, {})
  if (note) all[key] = note
  else if (key in all) delete all[key]
  else return
  write(NOTES, all)
}
