import { createHashRouter, Link, Outlet, RouterProvider, ScrollRestoration } from 'react-router-dom'
import UpdateBar from './components/UpdateBar.tsx'
import Settings from './pages/Settings.tsx'

function Layout() {
  return <><UpdateBar /><main><Outlet /></main><ScrollRestoration /></>
}

function Soon() {
  return (
    <div className="screen">
      <h1>Recettes</h1>
      <p className="lead">Le livre arrive. Vérifie d’abord que le partage fonctionne sur ce téléphone.</p>
      <Link className="button" to="/reglages" viewTransition>Relier la base familiale</Link>
    </div>
  )
}

const router = createHashRouter([
  { element: <Layout />, children: [
    { path: '/reglages', element: <Settings /> },
    { path: '*', element: <Soon /> },
  ] },
])

export default function App() {
  return <RouterProvider router={router} />
}
