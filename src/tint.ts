import type { CSSProperties } from 'react'

export interface Tint { bg: string; ink: string }

export const TINTS: Tint[] = [
  { bg: '#d33a24', ink: '#ffffff' }, { bg: '#ffd23f', ink: '#17251c' }, { bg: '#2a7048', ink: '#ffffff' }, { bg: '#6b2a5c', ink: '#ffffff' },
  { bg: '#f59a23', ink: '#17251c' }, { bg: '#1f5f8b', ink: '#ffffff' }, { bg: '#f7b5c4', ink: '#17251c' }, { bg: '#b8d86b', ink: '#17251c' },
]

/** À poser avec la classe `tinted`, qui adapte la couleur au thème sombre. */
export const tintStyle = (id: string) => ({ '--t': tint(id).bg, '--ti': tint(id).ink }) as CSSProperties

/** La couleur d'une recette, toujours la même sur tous les appareils. */
export function tint(id: string): Tint {
  let h = 0
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
  return TINTS[((h ^ (h >>> 13)) >>> 0) % TINTS.length]
}
