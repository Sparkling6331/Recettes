export interface Link { url: string; code: string }

const KEY = 'recettes.link'
const MARK = 'RECETTES-'

/** Seul Google peut recevoir le code familial : une invitation trafiquée ne doit pas l'envoyer ailleurs. */
export const isScriptUrl = (url: string) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)

export function makeInvitation(link: Link): string {
  const json = JSON.stringify({ u: link.url, c: link.code })
  return MARK + btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function parseInvitation(text: string): Link | null {
  const body = text.match(/RECETTES-([\w-]+)/)?.[1]
  if (!body) return null
  try {
    const { u, c } = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof u === 'string' && isScriptUrl(u) && typeof c === 'string' && c ? { url: u, code: c } : null
  } catch { return null }
}

export function getLink(): Link | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

export function setLink(link: Link | null): void {
  if (link) localStorage.setItem(KEY, JSON.stringify(link))
  else localStorage.removeItem(KEY)
}
