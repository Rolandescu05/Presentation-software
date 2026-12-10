import { fold } from './text'
import type { ParsedSong } from './formats/build'

/**
 * Printed songbooks. A song can be in several books, each with its own number,
 * so the books and numbers live in their own tables, not in song titles.
 * Each edition of a book is its own songbook (DN1 to DN5), because the numbers
 * change between editions.
 */

export interface SongbookInfo {
  /** Short code used in files and in search, e.g. "DN5" or "GYE". */
  code: string
  /** Full name, e.g. "Dicsérem Neved". */
  name: string
  /** What the books of one series share, e.g. "DN" for every Dicsérem Neved edition. */
  series: string
  /** Edition number within the series, or null when there is only one. */
  edition: number | null
  /** Shorter ways people type the code, e.g. "Gy" for GYE. */
  aliases: string[]
}

/** A song's place in a book, as the library shows it: "DN5 113". */
export interface SongbookRef {
  code: string
  number: string
}

/** Books the app knows by name. Other codes still import; their name is the code until it is renamed. */
export const KNOWN_SONGBOOKS: SongbookInfo[] = [
  { code: 'GYE', name: 'Gyülekezeti énekeskönyv', series: 'GYE', edition: null, aliases: ['Gy'] },
  ...[1, 2, 3, 4, 5].map(
    (n): SongbookInfo => ({ code: `DN${n}`, name: `Dicsérem Neved ${n}`, series: 'DN', edition: n, aliases: [] })
  )
]

/** Name and series for a book code, from the known books or guessed from the code ("DN6" is Dicsérem Neved 6). */
export function songbookInfo(code: string): SongbookInfo {
  const clean = code.trim().toUpperCase()
  const known = KNOWN_SONGBOOKS.find((b) => b.code === clean)
  if (known) return known
  const m = /^([A-Z]+)(\d+)$/.exec(clean)
  const series = m ? m[1] : clean
  const edition = m ? Number(m[2]) : null
  const sibling = KNOWN_SONGBOOKS.find((b) => b.series === series && b.edition !== null)
  const name = sibling && edition !== null ? sibling.name.replace(/\s*\d+$/, ` ${edition}`) : clean
  return { code: clean, name, series, edition, aliases: [] }
}

export function refText(ref: SongbookRef): string {
  return `${ref.code} ${ref.number}`
}

/** "085" and "85" are the same number; "12a" stays "12a". */
export function cleanNumber(number: string): string {
  return number.trim().replace(/^0+(?=\d)/, '').toLowerCase()
}

export interface BookQuery {
  /** What was typed for the book, in search form ("dn5", "gy", "dn"); empty for a bare number. */
  book: string
  number: string
}

/**
 * Read a search like "DN5 113", "dn5/113", "Gy 85", "DN 113" or just "113".
 * Null when the search is not a book and a number.
 */
export function parseBookQuery(query: string): BookQuery | null {
  const key = fold(query).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const m = /^(?:([a-z]+)\s?(\d+)?\s)?0*(\d+[a-z]?)$/.exec(key)
  if (m) return { book: m[1] ? `${m[1]}${m[2] ?? ''}` : '', number: cleanNumber(m[3]) }
  // "Gy85" works without a space; "DN5113" cannot be told apart, so a book with an edition needs one.
  const joined = /^([a-z]+)0*(\d+[a-z]?)$/.exec(key)
  return joined ? { book: joined[1], number: cleanNumber(joined[2]) } : null
}

/** Whether a song's book reference is what the search asked for. */
export function refMatches(ref: SongbookRef, query: BookQuery): boolean {
  if (cleanNumber(ref.number) !== query.number) return false
  if (!query.book) return true
  const info = songbookInfo(ref.code)
  const names = [info.code, ...info.aliases].map((n) => n.toLowerCase())
  // "DN" finds every edition, "Gy" finds GYE, "DN5" finds only DN5.
  return names.some((n) => n === query.book || (n.startsWith(query.book) && !/\d/.test(query.book)))
}

/** Notes from the conversion review ("GYE 74: printed ... check the book"), by "CODE number". */
export function parseReviewNotes(text: string): Map<string, string[]> {
  const notes = new Map<string, string[]>()
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z]+\d*)\s+0*(\d+[a-z]?)\b[^:]*:\s*(.+?)\s*$/.exec(line)
    if (!m) continue
    const key = `${m[1].toUpperCase()} ${cleanNumber(m[2])}`
    const list = notes.get(key) ?? []
    if (!list.includes(m[3])) list.push(m[3])
    notes.set(key, list)
  }
  return notes
}

/**
 * Songbook files print each verse once and the refrain once, after the first
 * verse. Number the verses and sing the refrain (with its pre-chorus) after
 * every verse that is not already followed by one. The refrain is still stored
 * once; only the singing order repeats it, and it can be changed in the editor.
 */
export function songbookOrder(song: ParsedSong): void {
  const verses = song.sections.filter((s) => s.type === 'verse' && s.number === null && !s.label)
  if (verses.length > 1) verses.forEach((s, i) => (s.number = i + 1))

  const printed = song.order
  const isRefrain = (i: number): boolean => ['chorus', 'prechorus'].includes(song.sections[i]?.type) && !song.sections[i]?.label
  const isVerse = (i: number): boolean => song.sections[i]?.type === 'verse' && !song.sections[i]?.label
  const first = printed.findIndex(isVerse)
  if (first < 0) return
  const refrain: number[] = []
  for (let i = first + 1; i < printed.length && isRefrain(printed[i]); i++) refrain.push(printed[i])
  if (!refrain.some((i) => song.sections[i].type === 'chorus')) return
  if (printed.filter((i) => song.sections[i].type === 'chorus').length > 1) return

  const order: number[] = []
  printed.forEach((index, pos) => {
    order.push(index)
    if (pos > first && isVerse(index) && !isRefrain(printed[pos + 1] ?? -1)) order.push(...refrain)
  })
  song.order = order
}

/** What a songbook import did, for the summary the operator sees. */
export interface SongbookImportResult {
  books: { code: string; name: string; added: number; updated: number; unchanged: number }[]
  /** Songs the conversion review asked to check against the printed book. */
  flagged: { songId: string; ref: string; title: string; notes: string[] }[]
  /** Files that could not be imported, one line each. */
  errors: string[]
}

/** Where the songbook files come from: a folder of .cho files, or a zip of them. */
export type SongbookSource = 'folder' | 'zip'
