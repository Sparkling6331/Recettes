import { useLocation, useNavigate } from 'react-router-dom'

/** Revient à l'écran précédent, et à `to` quand l'app vient de s'ouvrir ici. */
export default function Back({ to = '/', label = 'Retour' }: { to?: string; label?: string }) {
  const navigate = useNavigate(), { key } = useLocation()
  return <button className="ghost" onClick={() => key === 'default' ? navigate(to, { replace: true, viewTransition: true }) : navigate(-1)}>{label}</button>
}
