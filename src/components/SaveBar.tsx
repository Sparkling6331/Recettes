import { useBusy } from '../busy.ts'
import type { Issue } from '../importFormat.ts'

/** Montre le champ concerné, en ouvrant ce qui le cache. */
function show(field: string) {
  const parts = field.split('.')
  for (let n = parts.length; n > 0; n--) {
    const el = document.querySelector<HTMLElement>(`[data-field="${parts.slice(0, n).join('.')}"]`)
    if (!el) continue
    if (el instanceof HTMLDetailsElement) el.open = true
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    return
  }
}

export function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null
  return (
    <ul className="issues">
      {issues.map(i => <li key={i.field + i.message}><button type="button" className="link" data-level={i.level} onClick={() => show(i.field)}>{i.message}</button></li>)}
    </ul>
  )
}

export default function SaveBar({ issues, onSave }: { issues: Issue[]; onSave: () => void }) {
  const busy = useBusy()
  const blocking = issues.filter(i => i.level === 'block')
  return (
    <div className="save-bar">
      {blocking.length > 0 && <button type="button" className="link" onClick={() => show(blocking[0].field)}>{blocking.length === 1 ? 'Encore 1 point à corriger' : `Encore ${blocking.length} points à corriger`}</button>}
      <button type="button" className="button" disabled={busy || blocking.length > 0} onClick={onSave}>{busy ? 'Ajout des photos…' : 'Enregistrer'}</button>
    </div>
  )
}
