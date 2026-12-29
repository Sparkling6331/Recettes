import type { Link } from './invitation.ts'

/** Le script 2 ajoute l'envoi à Alexa. Le partage des recettes marche encore avec le 1. */
export const EXPECTED_SCRIPT = 1
const TIMEOUT = 30_000

export type ApiErrorKind = 'code' | 'conflict' | 'invalid' | 'missing' | 'home' | 'failure' | 'outdated' | 'unreachable'

const MESSAGES: Record<ApiErrorKind, string> = {
  code: 'Le code familial est refusé. Demande une nouvelle invitation.',
  conflict: 'Un autre appareil vient d’enregistrer.',
  invalid: 'Le script a refusé la demande.',
  missing: 'Cette photo n’est plus dans le Drive.',
  home: 'Home Assistant n’est pas encore relié au script Google.',
  failure: 'Le script Google a rencontré une erreur. Réessaie dans un instant.',
  outdated: 'Le script est trop ancien : mets-le à jour.',
  unreachable: 'Le script est injoignable. Vérifie la connexion et l’adresse.',
}

export class ApiError extends Error {
  kind: ApiErrorKind
  constructor(kind: ApiErrorKind) { super(MESSAGES[kind]); this.kind = kind }
}

/** Appelle le script. Sans en-tête : Google ne répond pas à la vérification que le navigateur ferait sinon. */
export async function call<T = object>(link: Link, action: string, fields: object = {}): Promise<T> {
  let text: string
  try {
    const res = await fetch(link.url, {
      method: 'POST',
      body: JSON.stringify({ ...fields, code: link.code, action }),
      signal: AbortSignal.timeout(TIMEOUT),
    })
    text = await res.text()
  } catch { throw new ApiError('unreachable') }

  let answer
  // Une page HTML à la place du JSON : panne, quota ou déploiement supprimé.
  try { answer = JSON.parse(text) } catch { throw new ApiError('failure') }
  if (typeof answer !== 'object' || answer === null) throw new ApiError('failure')
  if (!(answer.version >= EXPECTED_SCRIPT)) throw new ApiError('outdated')
  if (!answer.ok) throw new ApiError(answer.error in MESSAGES ? answer.error : 'failure')
  return answer
}
