import { useSyncExternalStore } from 'react'

/** Écran en paysage : la recherche et la liste tiennent dans un volet, à gauche. La même condition est dans `styles.css`. */
const wide = matchMedia('(orientation: landscape) and (min-width: 700px)')
export const useWide = () => useSyncExternalStore(fn => { wide.addEventListener('change', fn); return () => wide.removeEventListener('change', fn) }, () => wide.matches)
