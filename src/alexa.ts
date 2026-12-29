import { useLiveQuery } from 'dexie-react-hooks'
import { db, type RecettesDb } from './db.ts'
import { editShopping, formatShoppingAmount, formatShoppingLabel, type ShoppingItem } from './shopping.ts'
import { ApiError } from './sync/api.ts'
import type { CallScript } from './sync/photos.ts'

/** Un article en route vers Alexa. `sentAt` : quand le script Google l'a reçu, null s'il est encore sur l'appareil. */
export interface Outgoing { id: string; text: string; sentAt: number | null }
export interface Outbox { items: Outgoing[]; problem: string | null }

const KEY = 'alexa'
const MAX_TEXT = 200
const EMPTY: Outbox = { items: [], problem: null }

export async function readOutbox(base: RecettesDb = db): Promise<Outbox> {
  return (await base.local.get(KEY))?.value as Outbox | undefined ?? EMPTY
}

const edit = (base: RecettesDb, change: (box: Outbox) => Outbox) =>
  base.transaction('rw', base.local, async () => { await base.local.put({ key: KEY, value: change(await readOutbox(base)) }) })

/** Ce que la ligne dit d'Alexa. `onTheWay` : les envois de cet appareil qui ne sont pas arrivés. */
export function alexaStatus(item: ShoppingItem, onTheWay: ReadonlySet<string>): string | null {
  if (!item.alexa) return null
  if (onTheWay.has(item.alexa)) return 'En attente d’Alexa'
  // Un autre appareil a envoyé l'article, et n'a pas encore vu Home Assistant le prendre.
  return item.arrived ? 'Dans Alexa' : 'Envoi à Alexa demandé'
}

/** « farine (200 g) » : le nom d'abord, pour que la liste se lise et se trie bien. */
export function alexaText(item: ShoppingItem): string {
  const amount = formatShoppingAmount(item), end = amount && ` (${amount})`
  return formatShoppingLabel(item).slice(0, MAX_TEXT - end.length).trim() + end
}

/** Met les articles non cochés en route et les coche. Rend leur nombre. */
export function queueForAlexa(base: RecettesDb = db): Promise<number> {
  return base.transaction('rw', base.local, base.shopping, async () => {
    const added: Outgoing[] = []
    await editShopping(items => items.map(item => {
      if (item.checked) return item
      const id = crypto.randomUUID()
      added.push({ id, text: alexaText(item), sentAt: null })
      return { ...item, checked: true, alexa: id, arrived: undefined }
    }), base)
    await edit(base, box => ({ ...box, items: [...box.items, ...added] }))
    return added.length
  })
}

function explain(e: unknown): string {
  if (!(e instanceof ApiError)) return 'L’envoi à Alexa a échoué.'
  // Un script d'avant cette fonction ne connaît pas la demande.
  if (e.kind === 'invalid') return 'Le script Google doit être mis à jour pour l’envoi à Alexa.'
  if (e.kind === 'unreachable') return 'Le script Google est injoignable.'
  return e.message
}

/** Dépose ce qui attend, puis demande au script ce que Home Assistant a déjà pris. Ne fait rien si tout est arrivé. */
export async function flushAlexa(call: CallScript, base: RecettesDb = db): Promise<void> {
  const { items } = await readOutbox(base)
  if (!items.length) return
  const fresh = items.filter(i => i.sentAt === null), sent = items.filter(i => i.sentAt !== null).map(i => i.id)
  try {
    if (fresh.length) {
      await call('listAdd', { items: fresh.map(({ id, text }) => ({ id, text })) })
      const ids = new Set(fresh.map(i => i.id)), sentAt = Date.now()
      await edit(base, box => ({ ...box, items: box.items.map(i => (ids.has(i.id) ? { ...i, sentAt } : i)) }))
    }
    let taken = new Set<string>()
    if (sent.length) {
      const waiting = new Set((await call<{ waiting: string[] }>('listState', { ids: sent })).waiting)
      taken = new Set(sent.filter(id => !waiting.has(id)))
    }
    await base.transaction('rw', base.local, base.shopping, async () => {
      if (taken.size) await editShopping(items => items.map(i => (i.alexa && taken.has(i.alexa) ? { ...i, arrived: true } : i)), base)
      await edit(base, box => ({ items: box.items.filter(i => !taken.has(i.id)), problem: null }))
    })
  } catch (e) {
    await edit(base, box => ({ ...box, problem: explain(e) }))
  }
}

/** En changeant de base : ce qui n'est pas arrivé redevient à acheter. */
export function forgetAlexa(base: RecettesDb = db): Promise<void> {
  return base.transaction('rw', base.local, base.shopping, async () => {
    const lost = new Set((await readOutbox(base)).items.map(i => i.id))
    if (!lost.size) return
    await editShopping(items => items.map(item => (item.alexa && lost.has(item.alexa) ? { ...item, checked: false, alexa: undefined, arrived: undefined } : item)), base)
    await base.local.delete(KEY)
  })
}

export const useOutbox = (): Outbox => useLiveQuery(() => readOutbox()) ?? EMPTY
