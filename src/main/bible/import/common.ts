import { SaxesParser } from 'saxes'

export interface ParsedVerse {
  chapter: number
  verse: number
  text: string
}

export interface ParsedBook {
  osis: string
  /** The file's own name for the book, if it has one. */
  name: string
  short: string
  verses: ParsedVerse[]
}

export interface ParsedBible {
  format: string
  name: string
  abbrev: string
  language: string
  copyright: string
  books: ParsedBook[]
  warnings: string[]
}

/** Collapses whitespace and drops paragraph marks some editions keep. */
export function cleanVerse(text: string): string {
  return text
    .replace(/¶/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?”])/g, '$1')
    .trim()
}

/** Reads bytes as text: BOMs, the XML encoding declaration, else UTF-8, else Central European (Windows-1250). */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3))
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 300))
  const declared = /<\?xml[^>]*encoding=["']([\w.:-]+)["']/i.exec(head)?.[1]
  if (declared && !/^utf-?8$/i.test(declared)) {
    try {
      return new TextDecoder(declared.toLowerCase()).decode(bytes)
    } catch {
      // Unknown label: fall through to the guesses below.
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1250').decode(bytes)
  }
}

export interface XmlHandlers {
  open(name: string, attrs: Record<string, string>, selfClosing: boolean): void
  close(name: string): void
  text(text: string): void
}

/** Streams an XML document. Element and attribute names are lower-cased and lose their namespace prefix. */
export function walkXml(xml: string, handlers: XmlHandlers): void {
  const parser = new SaxesParser()
  // HTML entities some hand-made files use.
  Object.assign(parser.ENTITIES, { nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»' })
  const local = (name: string): string => (name.includes(':') ? name.slice(name.indexOf(':') + 1) : name).toLowerCase()
  parser.on('opentag', (tag) => {
    const attrs: Record<string, string> = {}
    for (const [k, v] of Object.entries(tag.attributes)) attrs[local(k)] = String(v)
    handlers.open(local(tag.name), attrs, tag.isSelfClosing)
  })
  // Self-closing tags get no close call: open() already saw selfClosing = true.
  parser.on('closetag', (tag) => {
    if (!tag.isSelfClosing) handlers.close(local(tag.name))
  })
  parser.on('text', (t) => handlers.text(t))
  parser.on('cdata', (t) => handlers.text(t))
  parser.on('error', (err) => {
    throw new Error(`The file is not valid XML: ${err.message}`)
  })
  parser.write(xml).close()
}

/** The name of the document's root element, lower case, without prefix. */
export function rootElement(xml: string): string | null {
  const body = xml.slice(0, 20000).replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<![\s\S]*?>/g, '')
  const name = /<\s*([A-Za-z_][\w:.-]*)/.exec(body)?.[1]
  if (!name) return null
  return (name.includes(':') ? name.slice(name.indexOf(':') + 1) : name).toLowerCase()
}

/** Guesses the language from letters and common short words, for files that do not say. */
export function guessLanguage(books: ParsedBook[]): string {
  const sample = books
    .flatMap((b) => b.verses.slice(0, 40))
    .slice(0, 400)
    .map((v) => v.text)
    .join(' ')
    .toLowerCase()
  const count = (re: RegExp): number => sample.match(re)?.length ?? 0
  const scores: [string, number][] = [
    ['hu', count(/[őű]/g) * 3 + count(/\b(és|az|hogy|nem|mert)\b/g)],
    ['ro', count(/[ăâîșțşţ]/g) * 3 + count(/\b(și|şi|lui|pentru|care)\b/g)],
    ['en', count(/\b(the|and|of|that|unto)\b/g)],
    ['de', count(/\b(und|der|die|das|nicht)\b/g)]
  ]
  scores.sort((a, b) => b[1] - a[1])
  return scores[0][1] > 5 ? scores[0][0] : ''
}

/** "Károli Gáspár revideált fordítás" → "KGRF". */
export function abbreviate(name: string): string {
  const words = name.split(/[\s_\-()]+/).filter((w) => /\p{L}/u.test(w))
  if (words.length === 1) return words[0].slice(0, 5).toUpperCase()
  return words
    .map((w) => w[0])
    .join('')
    .slice(0, 6)
    .toUpperCase()
}
