import { isChord } from '../chords'
import type { SectionType } from '../types'

export interface Header {
  type: SectionType
  number: number | null
  /** Custom label when the name is not a standard section name. */
  label: string
  /** "Chorus x2" sings it twice. */
  repeat: number
}

/** Section names in English, Hungarian and Romanian, folded to lower case without accents. */
const NAMES: [RegExp, SectionType][] = [
  [/^(verse|vers|versszak|strofa|strofe|stanza|szakasz|v)$/, 'verse'],
  [/^(pre-?chorus|pre-?refren|elorefren|pc|p)$/, 'prechorus'],
  [/^(chorus|refrain|refren|ref|korus|r|c)$/, 'chorus'],
  [/^(bridge|punte|pod|hid|b)$/, 'bridge'],
  [/^(intro|introducere|bevezeto|elojatek|i)$/, 'intro'],
  [/^(outro|o)$/, 'outro'],
  [/^(ending|end|final|finale|befejezes|vege|zaras|coda|e)$/, 'ending'],
  [/^(tag|t)$/, 'tag'],
  [/^(interlude|interludiu|kozjatek|atvezetes)$/, 'interlude'],
  [/^(instrumental|instrumentalis|solo|szolo)$/, 'instrumental']
]

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

export function sectionTypeFromName(name: string): SectionType | null {
  const key = fold(name).replace(/\.$/, '')
  for (const [pattern, type] of NAMES) if (pattern.test(key)) return type
  return null
}

export interface HeaderOptions {
  /** Accept any bracketed line as a header, with a custom label if the name is unknown. */
  anyBracketed?: boolean
}

/** A heading with a name of its own, e.g. "[Ending (quiet)]": typed by its first word when it can be. */
function customHeader(label: string, repeat: number): Header {
  const first = /^\p{L}+/u.exec(label)?.[0] ?? ''
  return { type: sectionTypeFromName(first) ?? 'verse', number: null, label, repeat }
}

/**
 * Recognise a section heading line: "Verse 1", "[Chorus]", "Refren:", "Strofa 2",
 * "2. versszak", "V1:", "Chorus x2". Returns null for lyric lines.
 * Single-letter codes (V, C, B) count only with a number or a colon, since
 * "[C]" alone is more likely a chord.
 */
export function parseHeader(raw: string, options: HeaderOptions = {}): Header | null {
  let line = raw.trim()
  if (!line || line.length > 40) return null
  const bracketed = /^\[[^\]]+\]$/.test(line) || /^\([^)]+\)$/.test(line)
  if (bracketed) line = line.slice(1, -1).trim()
  if (bracketed && isChord(line)) return null
  const colon = /:$/.test(line)
  line = line.replace(/:$/, '').trim()

  let repeat = 1
  const rep = /\s*\(?(?:x\s?(\d+)|(\d+)\s?x)\)?$/i.exec(line)
  if (rep && rep.index > 0) {
    repeat = Number(rep[1] ?? rep[2])
    line = line.slice(0, rep.index).trim()
  }

  // "2. versszak" or "Verse 2" or "V2" or "Refren 1"
  let match = /^(\d+)\.?\s+(\p{L}[\p{L}.-]*)$/u.exec(line)
  let name: string
  let number: number | null
  if (match) {
    name = match[2]
    number = Number(match[1])
  } else {
    match = /^(\p{L}[\p{L}.-]*?)\s*(\d+)?\.?$/u.exec(line)
    if (!match) {
      if (options.anyBracketed && bracketed) return customHeader(line, repeat)
      return null
    }
    name = match[1]
    number = match[2] ? Number(match[2]) : null
  }

  const type = sectionTypeFromName(name)
  if (!type) {
    if (options.anyBracketed && bracketed) return customHeader(line, repeat)
    return null
  }
  const short = fold(name).replace(/\.$/, '').length <= 2
  if (short && number === null && !colon && !(bracketed && options.anyBracketed)) return null
  if (short && bracketed && number === null && !options.anyBracketed) return null
  return { type, number, label: '', repeat }
}
