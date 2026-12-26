import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/** Le vrai code du script Google, chargé sans les services de Google. */
export function loadScript() {
  const context = vm.createContext({})
  vm.runInContext(readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8'), context)
  // Le résultat vient d'un autre contexte : la copie JSON permet les comparaisons strictes.
  return (req, env) => JSON.parse(JSON.stringify(context.handle(req, env)))
}

/** Un Drive en mémoire, avec la même interface que driveStore() dans Code.gs. */
export function memoryStore() {
  let data = null, n = 0
  const photos = new Map()
  return {
    adds: 0,
    trashed: [],
    rev: () => (data === null ? '' : `r${n}`),
    read: () => data,
    write(text) { data = text; return `r${++n}` },
    photoHas: id => photos.has(id),
    photoAdd(id, base64) { this.adds++; photos.set(id, base64) },
    photoGet: id => photos.get(id) ?? null,
    photoTrash(id) { if (photos.delete(id)) this.trashed.push(id) },
  }
}
