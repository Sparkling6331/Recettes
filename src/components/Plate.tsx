import { useMemo } from 'react'
import { dish } from '../dishes.ts'
import type { Recipe } from '../types.ts'
import { usePhoto } from '../usePhoto.ts'

/** Une assiette en volume : son ombre, le plat, puis la photo de couverture ou un plat dessiné, en couches. */
export default function Plate({ recipe }: { recipe: Recipe }) {
  const url = usePhoto(recipe.photos[0])
  const [base, top] = useMemo(() => dish(recipe.id, recipe.title), [recipe.id, recipe.title])
  return (
    <span className="plate" aria-hidden="true">
      <i />
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" fill="url(#china)" /><circle cx="50" cy="50" r="40" fill="url(#well)" /></svg>
      {url ? <img src={url} alt="" decoding="async" /> : <>
        <svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: base }} />
        <svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: top }} />
      </>}
    </span>
  )
}

/** Les dégradés que toutes les assiettes partagent. À poser une fois dans la page. */
export function PlateLight() {
  return (
    <svg className="plate-light" aria-hidden="true"><defs>
      <linearGradient id="china" x2="1" y2="1"><stop className="china-light" /><stop offset="1" className="china-shade" /></linearGradient>
      <linearGradient id="well" x2="1" y2="1"><stop className="china-shade" /><stop offset="1" className="china-light" /></linearGradient>
      <radialGradient id="light" cx=".35" cy=".3" r=".8"><stop stopColor="#fff" stopOpacity=".5" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopOpacity=".28" /></radialGradient>
    </defs></svg>
  )
}
