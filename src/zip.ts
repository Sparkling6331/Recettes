/** Un fichier ZIP, sans compression : les photos sont déjà en JPEG. Chaque entrée s'écrit et se lit seule, sans charger les autres en mémoire. */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})
function crc32(bytes: Uint8Array): number {
  let c = ~0
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8)
  return ~c >>> 0
}

const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50
const UTF8 = 0x800, DEFLATED = 8

function record(fields: [size: 2 | 4, value: number][]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0)))
  let at = 0
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true)
    else view.setUint32(at, value, true)
    at += size
  }
  return new Uint8Array(view.buffer)
}

export function createZip(now = new Date()) {
  const parts: BlobPart[] = [], index: BlobPart[] = []
  let offset = 0, indexSize = 0, count = 0
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate()
  return {
    add(path: string, data: ArrayBuffer): void {
      const name = new TextEncoder().encode(path)
      const common: [2 | 4, number][] = [[2, 20], [2, UTF8], [2, 0], [2, time], [2, date], [4, crc32(new Uint8Array(data))], [4, data.byteLength], [4, data.byteLength], [2, name.length], [2, 0]]
      const head = record([[4, LOCAL], ...common])
      // Un Blob par photo : le navigateur peut le garder hors de la mémoire.
      parts.push(head, name, new Blob([data]))
      const entry = record([[4, CENTRAL], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]])
      index.push(entry, name)
      offset += head.length + name.length + data.byteLength
      indexSize += entry.length + name.length
      count++
    },
    file: (name: string): File => new File([...parts, ...index, record([[4, END], [2, 0], [2, 0], [2, count], [2, count], [4, indexSize], [4, offset], [2, 0]])], name, { type: 'application/zip' }),
  }
}

/** Les entrées par chemin, chacune lue à la demande. Accepte aussi un ZIP refait par le téléphone ou l'ordinateur. */
export async function openZip(file: Blob): Promise<Map<string, () => Promise<ArrayBuffer>>> {
  const view = async (from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer())
  const tail = await view(Math.max(0, file.size - 65_557), file.size)
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== END) end--
  if (end < 0) throw new Error('ZIP incomplet')
  const start = tail.getUint32(end + 16, true), index = await view(start, start + tail.getUint32(end + 12, true))

  const entries = new Map<string, () => Promise<ArrayBuffer>>()
  for (let at = 0; at + 46 <= index.byteLength && index.getUint32(at, true) === CENTRAL;) {
    const method = index.getUint16(at + 10, true), size = index.getUint32(at + 20, true), nameSize = index.getUint16(at + 28, true), offset = index.getUint32(at + 42, true)
    const path = new TextDecoder().decode(new Uint8Array(index.buffer, at + 46, nameSize))
    const checksum = index.getUint32(at + 16, true)
    entries.set(path, async () => {
      if (method !== 0 && method !== DEFLATED) throw new Error('Compression inconnue')
      const head = await view(offset, offset + 30), from = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true)
      const data = file.slice(from, from + size)
      const bytes = method === DEFLATED ? await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : await data.arrayBuffer()
      if (crc32(new Uint8Array(bytes)) !== checksum) throw new Error('Entrée ZIP endommagée')
      return bytes
    })
    at += 46 + nameSize + index.getUint16(at + 30, true) + index.getUint16(at + 32, true)
  }
  return entries
}
