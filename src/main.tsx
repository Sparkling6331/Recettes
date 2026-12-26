import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './styles.css'
import App from './App.tsx'
import { startUpdateChecks } from './update.ts'

startUpdateChecks()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
