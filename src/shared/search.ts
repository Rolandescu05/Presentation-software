import { parseBookQuery, refMatches, type SongbookRef } from './songbooks'
import { fold } from './text'

/**
 * Song search that ignores accents, letter case and punctuation, so "osszes"
 * finds "Összes", "inima mea" finds "Inima mea," and "sa" finds both "să" and
 * the old cedilla "şa".
 */

/** Letters that do not split into a base letter and an accent in Unicode. */
const SPECIAL: Record<string, string> = { ß: 'ss', ł: 'l', đ: 'd', ø: 'o', æ: 'ae', œ: 'oe', ı: 'i' }

/** Search form of a text: accents removed, lower case, punctuation as spaces, single spaces. */
export function searchKey(text: string): string {
  return fold(text)
    .replace(/[ßłđøæœı]/g, (c) => SPECIAL[c])
    .replace(/\[[^\]\n]*\]/g, '')
    .replace(/['’‘`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** What the search box looks in. */
export type SearchField = 'all' | 'title' | 'lyrics'

export const SEARCH_FIELDS: { id: SearchField; label: string; hint: string }[] = [
  { id: 'all', label: 'All', hint: 'Search titles, authors, lyrics and songbook numbers like “DN5 113”' },
  { id: 'title', label: 'Title', hint: 'Search titles and songbook numbers only' },
  { id: 'lyrics', label: 'Lyrics', hint: 'Search the words of the songs' }
]

export interface Searchable {
  /** searchKey of the title. */
  titleKey: string
  /** searchKey of the authors and CCLI number. */
  infoKey: string
  /** searchKey of the lyrics, without chords. */
  lyricsKey: string
  /** Places in printed songbooks, so "DN5 113" or "Gy 85" finds the song. */
  refs?: SongbookRef[]
}

/** The words of a query, each in search form. Empty when there is nothing to search for. */
export function queryWords(query: string): string[] {
  const key = searchKey(query)
  return key ? key.split(' ') : []
}

/** Every word is found somewhere in the text, in any order. */
function hasAll(text: string, words: string[]): boolean {
  return words.every((w) => text.includes(w))
}

/**
 * How well a song matches, or 0 when it does not: the title starting with the
 * query beats the title holding it, which beats a hit only in the lyrics.
 */
export function matchScore(song: Searchable, words: string[], field: SearchField): number {
  if (words.length === 0) return 1
  const phrase = words.join(' ')
  if (field !== 'lyrics') {
    if (song.titleKey.startsWith(phrase)) return 5
    if (song.titleKey.includes(phrase)) return 4
    if (hasAll(song.titleKey, words)) return 3
    if (field === 'all' && hasAll(`${song.titleKey} ${song.infoKey}`, words)) return 2
  }
  if (field !== 'title') {
    if (song.lyricsKey.includes(phrase)) return 1.5
    if (hasAll(song.lyricsKey, words)) return 1
    if (field === 'all' && hasAll(`${song.titleKey} ${song.infoKey} ${song.lyricsKey}`, words)) return 0.5
  }
  return 0
}

/** The songs that match, best first; ties keep their order. */
export function searchSongs<T extends Searchable>(songs: T[], query: string, field: SearchField): T[] {
  const words = queryWords(query)
  if (words.length === 0) return songs
  // "DN5 113" or "Gy 85" is a book number; a bare number also finds book numbers, ahead of titles.
  const book = field === 'lyrics' ? null : parseBookQuery(query)
  const bookScore = (song: T): number => (book && song.refs?.some((r) => refMatches(r, book)) ? (book.book ? 10 : 6) : 0)
  return songs
    .map((song, i) => ({ song, i, score: Math.max(bookScore(song), matchScore(song, words, field)) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((r) => r.song)
}
