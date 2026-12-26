import { call } from './api.ts'
import type { Link } from './invitation.ts'

const EMPTY_BASE = JSON.stringify({ app: 'recettes', version: 1, tables: {}, deleted: {} })

/** Fait tout le chemin une fois, sans rien changer à la base. `onStep` annonce chaque étape avant de la faire. */
export async function testConnection(link: Link, onStep: (label: string) => void, makePhoto = samplePhoto): Promise<void> {
  onStep('Joindre le script')
  await call(link, 'hello')

  onStep('Lire la base')
  const base = await call<{ rev: string; data: string | null }>(link, 'read')

  onStep('Enregistrer la base')
  await call(link, 'write', { base: base.rev, data: base.data ?? EMPTY_BASE })

  onStep('Envoyer une photo')
  const id = crypto.randomUUID(), data = await makePhoto()
  await call(link, 'photoAdd', { id, data })

  onStep('Relire la photo')
  const back = await call<{ data: string }>(link, 'photoGet', { id })
  if (back.data !== data) throw new Error('La photo relue est différente de la photo envoyée.')

  onStep('Mettre la photo à la corbeille')
  await call(link, 'photoTrash', { id })
}

/** Une image de 1600 px, assez détaillée pour peser autant qu'une vraie photo. */
async function samplePhoto(): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 1200
  const g = canvas.getContext('2d')!
  for (let i = 0; i < 6000; i++) {
    g.fillStyle = `hsl(${Math.random() * 360} 70% 55%)`
    g.fillRect(Math.random() * 1600, Math.random() * 1200, 40, 40)
  }
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]
}
