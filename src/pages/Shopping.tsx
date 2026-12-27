import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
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

export default function ShoppingPage() {
  const items = useLiveQuery(() => readShopping()) ?? []
  const [draft, setDraft] = useState('')

  useEffect(() => { document.title = 'Courses · Recettes' }, [])

  const remaining = items.filter(i => !i.checked).length
  const checkedCount = items.length - remaining

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    if (await addManualShoppingItem(draft)) setDraft('')
  }

  async function shareList() {
    const result = await shareText('Liste de courses', formatShoppingText(items))
    if (result === 'copied') toast('Liste copiée')
    else if (result === 'failed') toast('Partage impossible sur cet appareil.')
  }

  async function clearAll() {
    if (!await confirm('Vider la liste de courses ?', 'Tous les articles seront supprimés de cet appareil.', 'Vider')) return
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
                            {item.sources.length > 0 && <small>{item.sources.join(' · ')}</small>}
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
