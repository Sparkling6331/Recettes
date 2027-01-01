import { lazy, Suspense } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createHashRouter, Outlet, RouterProvider, ScrollRestoration } from 'react-router-dom'
import DialogHost from './components/Dialog.tsx'
import { PlateLight } from './components/Plate.tsx'
import TimerBar from './components/TimerBar.tsx'
import Toast from './components/Toast.tsx'
import UpdateBar from './components/UpdateBar.tsx'
import { LibraryContext, readLibrary } from './library.ts'
import Home from './pages/Home.tsx'
import RecipePage from './pages/Recipe.tsx'

const CookPage = lazy(() => import('./pages/Cook.tsx'))
const EditPage = lazy(() => import('./pages/Edit.tsx'))
const ImportPage = lazy(() => import('./pages/Import.tsx'))
const Settings = lazy(() => import('./pages/Settings.tsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.tsx'))
function Start() { return localStorage.getItem('recettes.start') === 'today' ? <Dashboard /> : <Home /> }
const Planner = lazy(() => import('./pages/Planner.tsx'))
const ShoppingPage = lazy(() => import('./pages/Shopping.tsx'))

function Layout() {
  const library = useLiveQuery(() => readLibrary())
  if (!library) return null
  return (
    <LibraryContext value={library}>
      <PlateLight /><UpdateBar /><TimerBar /><main><Suspense fallback={null}><Outlet /></Suspense></main><Toast /><DialogHost /><ScrollRestoration />
    </LibraryContext>
  )
}

function Broken() {
  return (
    <div className="screen">
      <h1>L’app a rencontré un problème</h1>
      <p>Tes recettes ne sont pas effacées. Recharge l’app ; si cela continue, ferme-la puis rouvre-la.</p>
      <button className="button" onClick={() => location.reload()}>Recharger</button>
    </div>
  )
}

const router = createHashRouter([
  { element: <Layout />, errorElement: <Broken />, children: [
    { path: '/r/:id', element: <RecipePage /> },
    { path: '/cuisine/:id', element: <CookPage /> },
    { path: '/', element: <Start /> },
    { path: '/accueil', element: <Dashboard /> },
    { path: '/livre', element: <Home /> },
    { path: '/menus', element: <Planner /> },
    { path: '/courses', element: <ShoppingPage /> },
    { path: '/importer', element: <ImportPage /> },
    { path: '/nouvelle', element: <EditPage key="new" /> },
    { path: '/modifier/:id', element: <EditPage /> },
    { path: '/reglages', element: <Settings /> },
    { path: '*', element: <Home /> },
  ] },
])

export default function App() {
  return <RouterProvider router={router} />
}
