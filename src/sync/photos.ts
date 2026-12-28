import { db, type RecettesDb } from '../db.ts'
import { ApiError, call } from './api.ts'
import { getLink } from './invitation.ts'

export type CallScript = <T = object>(action: string, fields?: object) => Promise<T>

const MAX_SIDE = 1600, MAX_BYTES = 300_000

export function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  let text = ''
  // Par morceaux : une photo entière dépasse le nombre d'arguments permis.
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

export const fromBase64 = (text: string): ArrayBuffer => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer

/** Garde la photo sur l'appareil ; elle part vers le Drive dès qu'une recette enregistrée la cite. */
export async function storePhoto(data: ArrayBuffer, base: RecettesDb = db): Promise<string> {
  const id = crypto.randomUUID()
  await base.photos.add({ id, data, queued: 1 })
  return id
}

/** La copie de l'appareil, sinon celle du Drive, gardée ensuite pour le hors ligne. null : pas disponible pour l'instant. */
export async function loadPhoto(id: string, base: RecettesDb = db, callScript = currentCall()): Promise<ArrayBuffer | null> {
  const local = await base.photos.get(id)
  if (local) return local.data
  if (!callScript) return null
  try {
    const data = fromBase64((await callScript<{ data: string }>('photoGet', { id })).data)
    await base.photos.put({ id, data, queued: 0 })
    return data
  } catch (e) {
    if (e instanceof ApiError) return null
    throw e
  }
}

export function currentCall(): CallScript | null {
  const link = getLink()
  return link && ((action, fields) => call(link, action, fields))
}

/** Réduit la photo à 1600 px, en JPEG, et vise 300 Ko : une image très détaillée est un peu plus compressée. */
async function shrink(file: Blob): Promise<ArrayBuffer> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const ratio = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * ratio)
    canvas.height = Math.round(image.naturalHeight * ratio)
    const g = canvas.getContext('2d')!
    // Le JPEG n'a pas de transparence : sans fond, elle deviendrait noire.
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(image, 0, 0, canvas.width, canvas.height)
    let blob: Blob | null = null
    for (const quality of [0.8, 0.7, 0.6, 0.5]) {
      blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', quality))
      if (!blob) throw new Error()
      if (blob.size <= MAX_BYTES) break
    }
    return await blob!.arrayBuffer()
  } catch {
    throw new Error('Cette image est illisible. Essaie avec une autre photo.')
  } finally { URL.revokeObjectURL(url) }
}

export const addPhoto = async (file: Blob): Promise<string> => storePhoto(await shrink(file))

// Un accueil plein de photos ne doit pas lancer cent demandes à la fois : Google les refuserait.
let free = 4
const waiting: (() => void)[] = []
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (free > 0) free--
  else await new Promise<void>(next => waiting.push(next))
  try { return await work() } finally {
    const next = waiting.shift()
    if (next) next()
    else free++
  }
}

/** Une photo, à son tour. */
export const takePhoto = (id: string, base?: RecettesDb) => inTurn(() => loadPhoto(id, base))

const urls = new Map<string, Promise<string | null>>()

/** Une adresse affichable, la même pour toute la session : la retirer casserait les images déjà connues des écrans. Un échec n'est pas retenu : la photo peut arriver plus tard. */
export function photoUrl(id: string): Promise<string | null> {
  let url = urls.get(id)
  if (!url) {
    url = takePhoto(id).then(data => data && URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })))
    urls.set(id, url)
    url.then(found => { if (!found) urls.delete(id) }, () => urls.delete(id))
  }
  return url
}
