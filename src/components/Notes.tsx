import { useState } from 'react'
import { db } from '../db.ts'
import { getName, getPendingNote, setName, setPendingNote } from '../device.ts'
import { ask, confirm } from '../messages.ts'
import { normalize } from '../text.ts'
import type { Note } from '../types.ts'
import { useUnsaved } from '../update.ts'

const day = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'long', year: 'numeric' })

/** Les notes d'une recette ou d'une étape. Chacun ne modifie que les siennes. */
export default function Notes({ recipeId, stepId, notes, readOnly = false }: { recipeId: string; stepId: string | null; notes: Note[]; readOnly?: boolean }) {
  // null : fermé ; '' : nouvelle note ; sinon l'identifiant de la note modifiée.
  // Une note commencée se retrouve après un changement d'étape ou d'écran.
  const key = `${recipeId}:${stepId ?? ''}`
  const [kept] = useState(() => {
    const found = readOnly ? null : getPendingNote(key)
    return found && (!found.editing || notes.some(n => n.id === found.editing)) ? found : null
  })
  const [editing, setEditing] = useState<string | null>(kept?.editing ?? null)
  const [text, setText] = useState(kept?.text ?? '')
  const [asked, setAsked] = useState(false)
  useUnsaved(editing !== null && text.trim() !== '')
  const me = normalize(getName())

  function open(note?: Note) {
    setEditing(note?.id ?? '')
    setText(note?.text ?? '')
    setAsked(true)
  }
  function write(next: string) {
    setText(next)
    setPendingNote(key, next.trim() ? { editing: editing ?? '', text: next } : null)
  }
  function close() {
    setEditing(null)
    setText('')
    setPendingNote(key, null)
  }

  async function save() {
    const written = text.trim()
    if (!written) return
    if (editing) await db.notes.update(editing, { text: written })
    else {
      let author = getName()
      if (!author) {
        const answer = await ask({ title: 'Qui écrit ?', text: 'Ton prénom apparaîtra à côté de tes notes.', field: { label: 'Prénom' }, choices: [{ value: 'ok', label: 'Continuer', kind: 'main' }] })
        if (!answer) return
        author = answer.text
        setName(author)
      }
      await db.notes.add({ id: crypto.randomUUID(), recipeId, stepId, author, text: written, createdAt: Date.now() })
    }
    close()
  }

  const editor = (
    <form className="note" onSubmit={e => { e.preventDefault(); save() }}>
      <textarea aria-label="Ta note" rows={3} autoFocus={asked} value={text} onChange={e => write(e.target.value)} />
      <div className="row">
        <button className="link" disabled={!text.trim()}>Enregistrer</button>
        <button className="link" type="button" onClick={close}>Annuler</button>
      </div>
    </form>
  )

  return (
    <div className="notes">
      {notes.map(note => editing === note.id ? <div key={note.id}>{editor}</div> : (
        <div className="note" key={note.id}>
          <p>{note.text}</p>
          <small>{note.author}, {day.format(note.createdAt)}</small>
          {me && normalize(note.author) === me && (
            <div className="row">
              {!readOnly && <button className="link" onClick={() => open(note)}>Modifier</button>}
              <button className="link" onClick={async () => { if (await confirm('Supprimer cette note ?', 'Elle disparaîtra pour toute la famille.', 'Supprimer')) await db.notes.delete(note.id) }}>Supprimer</button>
            </div>
          )}
        </div>
      ))}
      {editing === '' && editor}
      {!readOnly && editing === null && <button className="add-pill" onClick={() => open()}>+ Note</button>}
    </div>
  )
}
