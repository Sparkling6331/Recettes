import { Link as NavLink } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { exportBackup, importBackup, openBackup, type Exported } from '../backup.ts'
import Back from '../components/Back.tsx'
import Bin from '../components/Bin.tsx'
import Categories from '../components/Categories.tsx'
import { ensureFashionFont, getLook, getName, getTheme, setLook, setName, setTheme, type Look, type Theme } from '../device.ts'
import { useLibrary } from '../library.ts'
import { ask, confirm, toast } from '../messages.ts'
import { saveFile } from '../share.ts'
import type { JoinMode, SyncState } from '../sync/engine.ts'
import { getLink, isScriptUrl, makeInvitation, parseInvitation, type Link } from '../sync/invitation.ts'
import { join, leave, syncNow, useSync } from '../sync/sync.ts'
import { testConnection } from '../sync/testConnection.ts'
import { APP_VERSION } from '../update.ts'

const CHOICES: [Look, string, string][] = [
  ['table', 'La table', 'Des cartes en relief à faire défiler.'],
  ['rail', 'Le présentoir', 'Une grande carte à la fois, à balayer.'],
  ['fashion', 'Fashion', 'Des couvertures de magazine sur un podium. Toute l’app change de style.'],
]

const THEMES: [Theme, string][] = [['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']]

export default function Settings() {
  const [name, keepName] = useState(getName)
  const [link, keep] = useState<Link | null>(getLink)
  const [look, keepLook] = useState(getLook)
  const [theme, keepTheme] = useState(getTheme)
  const sync = useSync()

  useEffect(() => {
    document.title = 'Réglages · Recettes'
    ensureFashionFont()
  }, [])

  return (
    <div className="screen">
      <Back />
      <h1>Réglages</h1>
      <NavLink to="/accueil" className="button plain">Mon accueil personnalisable</NavLink>
      <section className="card">
        <h2>Ton prénom</h2>
        <label htmlFor="name">Affiché à côté de tes notes</label>
        <input id="name" value={name} onChange={e => { keepName(e.target.value); setName(e.target.value) }} autoComplete="given-name" />
      </section>
      <section className="card looks" role="radiogroup" aria-labelledby="look">
        <h2 id="look">Affichage des recettes</h2>
        {CHOICES.map(([value, title, text]) => (
          <label key={value} data-look={value}>
            <input type="radio" name="look" checked={look === value} onChange={() => { keepLook(value); setLook(value) }} />
            <i aria-hidden="true"><b /><b /><b /></i>
            <span><strong>{title}</strong>{text}</span>
          </label>
        ))}
        <p className="soft">Ce choix ne change que cet appareil.</p>
      </section>
      <section className="card themes" role="radiogroup" aria-labelledby="theme">
        <h2 id="theme">Thème</h2>
        <div>
          {THEMES.map(([value, title]) => (
            <label key={value}><input type="radio" name="theme" checked={theme === value} onChange={() => { keepTheme(value); setTheme(value) }} />{title}</label>
          ))}
        </div>
        <p className="soft">Automatique suit le réglage de ton appareil.</p>
      </section>
      {link && <Shared link={link} sync={sync} onLeave={() => keep(null)} />}
      {(!link || sync.status === 'refused') && <Join onJoin={() => keep(getLink())} />}
      <Categories />
      <BackupCard />
      <Bin />
      <p className="version">Version {APP_VERSION}</p>
    </div>
  )
}

function BackupCard() {
  const [report, setReport] = useState('')
  const [busy, setBusy] = useState('')
  const [ready, setReady] = useState<Exported | null>(null)
  const [error, setError] = useState('')

  /** Deux appuis : les photos peuvent venir du Drive, et le téléphone n'accepte d'enregistrer un fichier que juste après un appui. */
  async function prepare() {
    setBusy('Préparation…')
    setError('')
    try {
      setReady(await exportBackup(undefined, (done, total) => setBusy(`Préparation… ${done} ${total > 1 ? 'photos' : 'photo'} sur ${total}`)))
    } catch { setError('Impossible de créer la sauvegarde.') } finally { setBusy('') }
  }

  async function keep() {
    if (ready && await saveFile(ready.file)) { setReady(null); toast('Sauvegarde enregistrée') }
  }

  async function restoreFile(file?: File) {
    if (!file) return
    setReport('')
    setBusy('Import…')
    setError('')
    try {
      const parsed = await openBackup(file)
      const active = parsed.recipes.filter(r => r.deletedAt === undefined).length
      if (!await confirm(
        'Importer cette sauvegarde ?',
        `Elle contient ${active} ${active > 1 ? 'recettes' : 'recette'}. Rien n’est effacé : ce qui manque est ajouté, même ce qui a été supprimé depuis, et la version la plus récente est gardée.`,
        'Importer',
      )) return
      const done = await importBackup(parsed)
      setReady(null)
      setReport(`Recettes · ${done.recipes} — Notes · ${done.notes} — Catégories · ${done.categories} — Photos récupérées · ${done.photos} — Photos manquantes · ${done.missing ?? 0}`)
      toast(done.recipes ? `${done.recipes} ${done.recipes > 1 ? 'recettes importées' : 'recette importée'}` : 'Import terminé')
    } catch (e) { setError(e instanceof Error ? e.message : 'Sauvegarde illisible.') } finally { setBusy('') }
  }

  return (
    <details className="card">
      <summary><h2>Sauvegarde</h2></summary>
      {report && <p role="status">{report}</p>}
      <p className="soft">Exporte une copie complète de ton livre dans un fichier ZIP : les recettes, les notes, les catégories, et chaque photo rangée au nom de sa recette. Ou restaure un fichier existant.</p>
      {ready ? <>
        <p>{ready.recipes} {ready.recipes > 1 ? 'recettes' : 'recette'} et {ready.photos} {ready.photos > 1 ? 'photos' : 'photo'}.</p>
        {ready.missing > 0 && <p className="bad" role="alert">{ready.missing > 1 ? `${ready.missing} photos n’ont pas pu être récupérées` : 'Une photo n’a pas pu être récupérée'} du Drive. Pour une copie complète, vérifie la connexion et recommence.</p>}
        <button className="button" onClick={keep}>Enregistrer le fichier</button>
        {ready.missing > 0 && <button className="button plain" onClick={prepare} disabled={!!busy}>{busy || 'Recommencer'}</button>}
      </> : <button className="button plain" onClick={prepare} disabled={!!busy}>{busy || 'Préparer une sauvegarde'}</button>}
      <label className="button plain file-button">
        Importer une sauvegarde
        <input type="file" accept=".zip,application/zip,.json,application/json" disabled={!!busy} onChange={e => { void restoreFile(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {error && <p className="bad" role="alert">{error}</p>}
    </details>
  )
}

const moment = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function describe({ status, pending, lastSync, message }: SyncState): string {
  if (status === 'syncing') return 'Synchronisation en cours…'
  if (status === 'offline') return pending ? 'Hors ligne. Tes changements partiront dès le retour du réseau.' : 'Hors ligne. Tes recettes restent consultables.'
  if (status === 'unreachable') return `Le script Google ne répond pas.${pending ? ' Tes changements restent sur cet appareil en attendant.' : ''} Vérifie ta connexion. Si elle marche, préviens la personne qui a installé le script.`
  if (status === 'refused') return 'Le code familial a changé. Demande une nouvelle invitation.'
  if (status === 'outdated') return 'Le script Google est trop ancien : mets-le à jour.'
  if (status === 'error') return message ?? 'Synchronisation impossible pour l’instant.'
  if (pending) return 'Des changements attendent d’être envoyés.'
  return lastSync ? `À jour, vérifié le ${moment.format(lastSync)}.` : 'Cet appareil est relié.'
}

function Shared({ link, sync, onLeave }: { link: Link; sync: SyncState; onLeave: () => void }) {
  const [byHand, setByHand] = useState('')
  const [trial, setTrial] = useState<{ steps: string[]; state: 'running' | 'done' | 'failed'; message?: string } | null>(null)
  const bad = ['unreachable', 'refused', 'outdated', 'error'].includes(sync.status)

  async function copyInvitation() {
    const text = makeInvitation(link)
    try {
      await navigator.clipboard.writeText(text)
      toast('Invitation copiée')
    } catch { setByHand(text) }
  }

  async function runTest() {
    const steps: string[] = []
    setTrial({ steps, state: 'running' })
    try {
      await testConnection(link, label => { steps.push(label); setTrial({ steps: [...steps], state: 'running' }) })
      setTrial({ steps, state: 'done' })
    } catch (e) {
      setTrial({ steps, state: 'failed', message: e instanceof Error ? e.message : 'Erreur inconnue.' })
    }
  }

  async function quit() {
    if (!await confirm('Quitter la base familiale ?', `Les recettes restent sur cet appareil, mais ne seront plus partagées.${sync.pending ? ' Tes derniers changements n’ont pas encore été envoyés.' : ''}`, 'Quitter')) return
    leave()
    onLeave()
  }

  return (
    <section className="card">
      <h2>Base familiale</h2>
      <p className={bad ? 'bad' : ''} role="status">{describe(sync)}</p>
      <button className="button" onClick={() => syncNow()} disabled={sync.status === 'syncing'}>Synchroniser</button>
      <button className="button plain" onClick={copyInvitation}>Copier l’invitation</button>
      <p className="soft">Envoie-la en privé : elle donne accès à toutes les recettes.</p>
      {byHand && <textarea aria-label="Invitation à copier" readOnly rows={4} value={byHand} onFocus={e => e.target.select()} />}
      <button className="button plain" onClick={runTest} disabled={trial?.state === 'running'}>Tester la connexion</button>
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
      <button className="link danger" onClick={quit}>Quitter la base</button>
    </section>
  )
}

function Join({ onJoin }: { onJoin: () => void }) {
  const { recipes } = useLibrary()
  const [invitation, setInvitation] = useState('')
  const [url, setUrl] = useState('')
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function connect(link: Link) {
    setProblem('')
    let mode: JoinMode = 'merge'
    // Un nouveau code pour la même base ne change rien aux recettes d'ici.
    if (recipes.length && getLink()?.url !== link.url) {
      const n = recipes.length
      const answer = await ask({
        title: n === 1 ? 'Tu as déjà 1 recette ici' : `Tu as déjà ${n} recettes ici`, text: 'Que faire avec la base familiale ?',
        choices: [{ value: 'merge', label: 'Les ajouter à la base', kind: 'main' }, { value: 'replace', label: 'Repartir de la base' }],
      })
      if (!answer) return
      mode = answer.choice as JoinMode
      if (mode === 'replace' && !await confirm('Effacer les recettes de cet appareil ?', 'Elles seront remplacées par celles de la base familiale.', 'Effacer et rejoindre')) return
    }
    setBusy(true)
    try {
      await join(link, mode)
      onJoin()
      toast('Cet appareil est relié')
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Connexion impossible.') }
    setBusy(false)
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

  return (
    <>
      <section className="card">
        <h2>J’ai reçu une invitation</h2>
        <label htmlFor="invitation">Colle le message reçu</label>
        <textarea id="invitation" rows={3} value={invitation} onChange={e => setInvitation(e.target.value)} autoCapitalize="off" spellCheck={false} />
        <button className="button" onClick={acceptInvitation} disabled={busy || !invitation.trim()}>{busy ? 'Connexion…' : 'Rejoindre la base'}</button>
      </section>
      <details className="card">
        <summary><h2>J’ai installé le script</h2></summary>
        <label htmlFor="url">Adresse du script</label>
        <input id="url" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://script.google.com/…/exec" />
        <label htmlFor="code">Code familial</label>
        <input id="code" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} />
        <button className="button" onClick={acceptScript} disabled={busy}>{busy ? 'Connexion…' : 'Relier cet appareil'}</button>
      </details>
      {problem && <p className="bad" role="alert">{problem}</p>}
    </>
  )
}
