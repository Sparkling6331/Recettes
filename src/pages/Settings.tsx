import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { getLink, isScriptUrl, makeInvitation, parseInvitation, setLink, type Link } from '../sync/invitation.ts'
import { testConnection } from '../sync/testConnection.ts'
import { APP_VERSION } from '../update.ts'

interface Trial { steps: string[]; state: 'running' | 'done' | 'failed'; message?: string }

export default function Settings() {
  const [link, keep] = useState<Link | null>(getLink)
  const [invitation, setInvitation] = useState('')
  const [url, setUrl] = useState('')
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState('')
  const [trial, setTrial] = useState<Trial | null>(null)

  function connect(next: Link | null) {
    setLink(next)
    keep(next)
    setTrial(null)
    setProblem('')
    setNotice('')
    if (next) { setInvitation(''); setUrl(''); setCode('') }
  }

  function acceptInvitation() {
    const found = parseInvitation(invitation)
    if (found) connect(found)
    else setProblem('Cette invitation est incomplète. Copie tout le message reçu, puis recommence.')
  }

  function acceptScript() {
    const next = { url: url.trim(), code: code.trim() }
    if (!isScriptUrl(next.url)) setProblem('L’adresse doit commencer par https://script.google.com/macros/s/ et finir par /exec.')
    else if (!next.code) setProblem('Colle le code familial affiché dans le journal du script.')
    else connect(next)
  }

  async function copyInvitation() {
    const text = makeInvitation(link!)
    try {
      await navigator.clipboard.writeText(text)
      setNotice('Invitation copiée. Envoie-la en privé : elle donne accès à toutes les recettes.')
    } catch { setNotice(text) }
  }

  async function runTest() {
    const steps: string[] = []
    setTrial({ steps, state: 'running' })
    try {
      await testConnection(link!, label => { steps.push(label); setTrial({ steps: [...steps], state: 'running' }) })
      setTrial({ steps, state: 'done' })
    } catch (e) {
      setTrial({ steps, state: 'failed', message: e instanceof Error ? e.message : 'Erreur inconnue.' })
    }
  }

  return (
    <div className="screen">
      <RouterLink className="ghost" to="/" viewTransition>Retour</RouterLink>
      <h1>Réglages</h1>

      {link ? (
        <section className="card">
          <h2>Base familiale</h2>
          <p>Cet appareil est relié.</p>
          <button className="button" onClick={runTest} disabled={trial?.state === 'running'}>Tester la connexion</button>
          {trial && (
            <ol className="trial" aria-live="polite">
              {trial.steps.map((label, i) => {
                const last = i === trial.steps.length - 1
                const state = !last || trial.state === 'done' ? 'ok' : trial.state === 'failed' ? 'ko' : 'wait'
                return <li key={label} data-state={state}>{label}</li>
              })}
            </ol>
          )}
          {trial?.state === 'done' && <p className="good" role="status">Tout fonctionne sur cet appareil.</p>}
          {trial?.state === 'failed' && <p className="bad" role="alert">{trial.message}</p>}
          <button className="button plain" onClick={copyInvitation}>Copier l’invitation</button>
          {notice && <p className="notice" role="status">{notice}</p>}
          <button className="button plain" onClick={() => connect(null)}>Quitter la base</button>
        </section>
      ) : (
        <>
          <section className="card">
            <h2>J’ai reçu une invitation</h2>
            <label htmlFor="invitation">Colle le message reçu</label>
            <textarea id="invitation" rows={3} value={invitation} onChange={e => setInvitation(e.target.value)} autoCapitalize="off" spellCheck={false} />
            <button className="button" onClick={acceptInvitation} disabled={!invitation.trim()}>Rejoindre la base</button>
          </section>
          <details className="card">
            <summary><h2>J’ai installé le script</h2></summary>
            <label htmlFor="url">Adresse du script</label>
            <input id="url" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://script.google.com/…/exec" />
            <label htmlFor="code">Code familial</label>
            <input id="code" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} />
            <button className="button" onClick={acceptScript}>Relier cet appareil</button>
          </details>
          {problem && <p className="bad" role="alert">{problem}</p>}
        </>
      )}
      <p className="version">Version {APP_VERSION}</p>
    </div>
  )
}
