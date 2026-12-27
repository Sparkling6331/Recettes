/** Les calculs de la vue en relief, sans DOM. */
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

/** La table : inclinaison en degrés. `t` : -1 en haut de l'écran, 0 au milieu, 1 en bas, où la carte est presque couchée. */
export const lean = (t: number) => 16 + 34 * clamp((t - .3) / .8, 0, 1) - 14 * clamp((-t - .3) / .7, 0, 1)

/** Le présentoir : `d` compte les cartes depuis celle de face. `pull` : de combien elles se resserrent, en % de carte ; plus sur une scène large, pour en voir davantage. */
export function turn(d: number, pull = 22): string {
  const e = clamp(d, -3.2, 3.2), far = Math.abs(e)
  return `translateX(${(-e * pull).toFixed(1)}%) translateZ(${(-150 * far).toFixed(0)}px) rotateY(${(-clamp(e, -1, 1) * 48).toFixed(1)}deg) rotateX(${(4 * (1 - Math.min(far, 1))).toFixed(1)}deg)`
}

/**
 * Le défilé : la carte arrive du fond, un côté puis l'autre, prend la pose au milieu et sort par la gauche.
 * Chaque carte occupe toute la largeur du rail : on annule d'abord ce décalage. À regarder depuis `eye`.
 * `spread` : l'écart de côté, en % de carte ; plus grand sur une scène large.
 */
export function walk(d: number, i: number, spread = 34): string {
  const back = clamp(d, 0, 4), gone = clamp(-d, 0, 1), side = i % 2 ? 1 : -1
  const x = side * spread * Math.min(back, 1) - 125 * gone
  const sway = Math.sin(d * 2 * Math.PI)
  return `translateX(${(-d * 100 + x).toFixed(1)}%) translateZ(${(-430 * back + 120 * gone).toFixed(0)}px) translateY(${(-9 * back).toFixed(1)}%) rotateY(${(-side * 16 * Math.min(back, 1) - 40 * gone).toFixed(1)}deg) rotateZ(${(1.6 * sway).toFixed(1)}deg)`
}

/** Le point de vue du défilé : le milieu du rail, vu de la place de la carte. Pas de `perspective()` dans `walk` : Safari l'affiche de travers. */
export const eye = (d: number) => `${(50 - d * 100).toFixed(1)}% 50%`

/** Le déplacement qui superpose le cadre `to` au cadre `from`. */
export function over(from: DOMRect, to: DOMRect): string {
  const x = from.x + from.width / 2 - to.x - to.width / 2, y = from.y + from.height / 2 - to.y - to.height / 2
  return `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})`
}
