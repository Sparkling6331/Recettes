import { useEffect, useRef, useState } from 'react'
import { track } from '../busy.ts'
import { toast } from '../messages.ts'
import { addPhoto } from '../sync/photos.ts'
import { usePhoto } from '../usePhoto.ts'

interface Props {
  ids: string[]
  /** Sans lui, les photos se regardent mais ne se changent pas. */
  onChange?: (edit: (ids: string[]) => string[]) => void
  /** La première photo est la couverture de la recette. */
  cover?: boolean
}

export default function PhotoStrip({ ids, onChange, cover = false }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function add(files: File[]) {
    setBusy(true)
    for (const file of files) {
      try {
        const id = await addPhoto(file)
        onChange?.(list => [...list, id])
      } catch (e) { toast(e instanceof Error ? e.message : 'Photo impossible à ajouter.') }
    }
    setBusy(false)
  }

  if (!ids.length && !onChange) return null
  return (
    <div className="shots" data-empty={!ids.length}>
      {ids.map((id, i) => <Thumb key={id} id={id} label={cover && i === 0 ? 'Couverture' : ''} onOpen={() => setOpen(id)} />)}
      {onChange && (
        <label className={ids.length ? 'add' : 'add-pill'}>
          {busy ? 'Ajout…' : '+ Photo'}
          <input type="file" accept="image/*" multiple disabled={busy} onChange={e => { track(add([...e.target.files ?? []])); e.target.value = '' }} />
        </label>
      )}
      {open && ids.includes(open) && (
        <Viewer id={open} onClose={() => setOpen(null)}>
          {onChange && cover && ids[0] !== open && <button className="button plain" onClick={() => { onChange(list => [open, ...list.filter(x => x !== open)]); setOpen(null) }}>Mettre en couverture</button>}
          {onChange && <button className="button plain" onClick={() => { onChange(list => list.filter(x => x !== open)); setOpen(null) }}>Retirer la photo</button>}
        </Viewer>
      )}
    </div>
  )
}

function Thumb({ id, label, onOpen }: { id: string; label: string; onOpen: () => void }) {
  const url = usePhoto(id)
  return (
    <button type="button" className="thumb" onClick={onOpen} aria-label={label ? `Voir la photo de couverture` : 'Voir la photo'}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <span className="waiting">En attente</span>}
      {label && <span>{label}</span>}
    </button>
  )
}

function Viewer({ id, onClose, children }: { id: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const url = usePhoto(id)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="viewer" aria-label="Photo" onCancel={e => { e.preventDefault(); onClose() }}>
      {url ? <img src={url} alt="Photo agrandie" /> : <p>Cette photo n’est pas encore disponible sur cet appareil.</p>}
      <div className="viewer-actions">{children}<button className="button" onClick={onClose}>Fermer</button></div>
    </dialog>
  )
}
