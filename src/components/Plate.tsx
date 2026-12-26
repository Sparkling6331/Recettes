import { TINTS, tint } from '../tint.ts'
import type { Recipe } from '../types.ts'
import { usePhoto } from '../usePhoto.ts'

/** La photo de couverture, sinon une assiette dessinée. `named` : l'élément qui se transforme d'un écran à l'autre. */
export default function Plate({ recipe, named = false }: { recipe: Recipe; named?: boolean }) {
  const url = usePhoto(recipe.photos[0])
  const style = named ? { viewTransitionName: 'plate' } : undefined
  if (url) return <img className="plate" src={url} alt="" loading={named ? 'eager' : 'lazy'} decoding={named ? 'sync' : 'async'} style={style} />
  const at = TINTS.findIndex(t => t.bg === tint(recipe.id).bg)
  const [food, sauce, herb] = [3, 4, 7].map(n => TINTS[(at + n) % TINTS.length].bg)
  return (
    <svg className="plate" viewBox="0 0 100 100" aria-hidden="true" style={style}>
      <circle cx="50" cy="50" r="49" fill="#f6f3ec" />
      <circle cx="50" cy="50" r="42" fill="none" stroke="#0001" strokeWidth="2" />
      <circle cx="50" cy="50" r="33" fill={food} />
      <path d="M32 52c4-24 40-22 36 0s-30 16-24 1 22-6 12 2" fill="none" stroke={sauce} strokeWidth="5" strokeLinecap="round" />
      <circle cx="62" cy="38" r="4" fill={herb} /><circle cx="38" cy="66" r="3" fill={herb} />
    </svg>
  )
}
