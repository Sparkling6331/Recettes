import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './styles.css'
import App from './App.tsx'
import { startSync } from './sync/sync.ts'
import { startUpdateChecks } from './update.ts'

startUpdateChecks()
startSync()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
