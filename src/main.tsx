import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bodoni-moda'
import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './styles.css'
import App from './App.tsx'
import { startTheme } from './device.ts'
import { cleanPhotos } from './draft.ts'
import { startSync } from './sync/sync.ts'
import { avoidSafariFreeze } from './transitions.ts'
import { startUpdateChecks } from './update.ts'

avoidSafariFreeze()
startTheme()
startUpdateChecks()
startSync()
cleanPhotos().catch(() => {})

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
