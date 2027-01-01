import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { alexaStatus, queueForAlexa, useOutbox, type Outbox } from '../alexa.ts'
import Back from '../components/Back.tsx'
import { confirm, toast } from '../messages.ts'
import { shareText } from '../share.ts'
import {
  AISLES,
  addManualShoppingItem,
  clearAllShopping,
  clearCheckedShopping,
  formatShoppingAmount,
  formatShoppingLabel,
  formatShoppingText,
  readShopping,
  removeShoppingItem,
  toggleShoppingItem,
} from '../shopping.ts'
import { getLink } from '../sync/invitation.ts'
import { sendToAlexa } from '../sync/sync.ts'

/** Au-delà, Home Assistant aurait dû passer plusieurs fois. */
const LATE = 20 * 60_000

function describeOutbox({ items, problem }: Outbox): string {
  const n = items.length, some = n === 1 ? '1 article' : `${n} articles`
  if (problem) return `${problem} ${n === 1 ? 'L’article reste en attente et repartira' : `Les ${n} articles restent en attente et repartiront`} à la prochaine ouverture.`
  const late = items.some(i => i.sentAt !== null && Date.now() - i.sentAt > LATE)
  return `${some} en attente d’Alexa. ${late ? 'Home Assistant ne vient pas les chercher : vérifie qu’il est allumé.' : 'Home Assistant passe toutes les 5 minutes.'}`
}

export default function ShoppingPage() {
  const items = useLiveQuery(() => readShopping()) ?? []
  const outbox = useOutbox(), onTheWay = new Set(outbox.items.map(i => i.id))
  const [draft, setDraft] = useState('')

  useEffect(() => { document.title = 'Courses · Recettes' }, [])

  const remaining = items.filter(i => !i.checked).length
  const checkedCount = items.length - remaining

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    if (await addManualShoppingItem(draft)) setDraft('')
  }

  async function toAlexa() {
    const n = await queueForAlexa()
    toast(n === 1 ? '1 article part vers Alexa' : `${n} articles partent vers Alexa`)
    // Un envoi déjà en cours est parti sans ces articles : il en faut un autre.
    await sendToAlexa()
    await sendToAlexa()
  }

  async function shareList() {
    const result = await shareText('Liste de courses', formatShoppingText(items))
    if (result === 'copied') toast('Liste copiée')
    else if (result === 'failed') toast('Partage impossible sur cet appareil.')
  }

  async function clearAll() {
    if (!await confirm('Vider la liste de courses ?', getLink() ? 'Tous les articles seront supprimés pour toute la famille.' : 'Tous les articles seront supprimés de cet appareil.', 'Vider')) return
    await clearAllShopping()
    toast('Liste vidée')
  }

  return (
    <div className="screen shopping">
      <div className="bar">
        <Back />
        {items.length > 0 && <button className="ghost" onClick={shareList}>Partager</button>}
      </div>
      <h1>Courses{remaining > 0 ? ` (${remaining})` : ''}</h1>
      <form className="shopping-add" onSubmit={add}>
        <input
          id="shopping-new"
          name="item"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          aria-label="Ajouter un article"
          placeholder="Ex. 200 g de farine, pain…"
        />
        <button className="button" disabled={!draft.trim()}>Ajouter</button>
      </form>
      {getLink() && remaining > 0 && <button className="button plain" onClick={toAlexa}>Envoyer à Alexa</button>}
      <p className={outbox.problem ? 'bad' : 'soft'} role="status" hidden={!outbox.items.length}>{outbox.items.length > 0 && describeOutbox(outbox)}</p>

      {items.length === 0 ? (
        <section className="card">
          <p className="lead">Ta liste de courses est vide.</p>
          <p className="soft">Ajoute des articles ci-dessus, ou appuie sur « + Ajouter aux courses » depuis n’importe quelle recette : les quantités d’un même ingrédient se cumulent automatiquement par rayon.</p>
        </section>
      ) : (
        <>
          {AISLES.map(aisle => {
            const group = items.filter(i => i.aisle === aisle)
            if (!group.length) return null
            const ordered = [...group.filter(i => !i.checked), ...group.filter(i => i.checked)]
            return (
              <section key={aisle} className="aisle">
                <h2>{aisle}</h2>
                <ul className="shopping-list">
                  {ordered.map(item => {
                    const amount = formatShoppingAmount(item)
                    const label = formatShoppingLabel(item)
                    return (
                      <li key={item.id}>
                        <button className="shopping-item" aria-pressed={item.checked} onClick={() => toggleShoppingItem(item.id)}>
                          <i aria-hidden="true" />
                          <span className="shopping-body">
                            <strong>{amount && <b>{amount}</b>} {label}</strong>
                            {item.week && <small>Menus du {item.week.split("-").reverse().join("/")}</small>}
                            {item.sources.length > 0 && <small>{item.sources.join(' · ')}</small>}
                            {item.alexa && <small>{alexaStatus(item, onTheWay)}</small>}
                          </span>
                        </button>
                        <button className="icon" onClick={() => removeShoppingItem(item.id)} aria-label={`Retirer ${label}`}>✕</button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
          <div className="shopping-footer">
            {checkedCount > 0 && <button className="button plain" onClick={() => clearCheckedShopping()}>Retirer les cochés ({checkedCount})</button>}
            <button className="link danger" onClick={clearAll}>Vider la liste</button>
          </div>
        </>
      )}
    </div>
  )
}
