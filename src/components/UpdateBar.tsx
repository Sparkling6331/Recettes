import { useState } from 'react'
import { hasUnsaved, installUpdate, useAvailableVersion } from '../update.ts'

export default function UpdateBar() {
  const version = useAvailableVersion()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  if (!version) return null

  async function update() {
    if (hasUnsaved()) return setProblem('Termine d’abord ce que tu fais.')
    setBusy(true)
    try {
      await installUpdate()
    } catch {
      setBusy(false)
      setProblem(hasUnsaved() ? 'Termine d’abord ce que tu fais.' : 'Mise à jour impossible, réessaie.')
    }
  }

  return (
    <div className="update-bar" role="status">
      <span>{problem || `Nouvelle version disponible : ${version}`}</span>
      <button className="small-button" onClick={update} disabled={busy}>{busy ? 'Mise à jour…' : 'Mettre à jour'}</button>
    </div>
  )
}
