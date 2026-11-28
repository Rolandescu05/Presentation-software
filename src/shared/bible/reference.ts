import { BOOKS, BOOKS_BY_OSIS, BOOK_NAME_LANGUAGES, bookKey, bookOrder, type BookNameLanguage } from './books'
import type { BibleReference, VerseRange } from './types'

/** Extra book names, usually the ones an imported translation uses. */
export interface BookNameSource {
  osis: string
  language: string
  names: string[]
}

interface Entry {
  osis: string
  language: string
}

export interface BookSuggestion {
  osis: string
  name: string
}

/**
 * Finds books by any name or abbreviation in Hungarian, Romanian, English or
 * an imported translation's own names. Where a name means different books in
 * different languages ("Jud" is Judges in Romanian, Jude in English), the
 * language listed first wins.
 */
export class BookIndex {
  private keys = new Map<string, Entry[]>()
  private display = new Map<string, Map<string, string>>()

  constructor(extra: BookNameSource[] = []) {
    for (const book of BOOKS) {
      for (const lang of BOOK_NAME_LANGUAGES) {
        const n = book.names[lang]
        this.add(book.osis, lang, [n.name, n.short, ...n.aliases])
        this.setDisplay(book.osis, lang, n.name)
      }
      this.add(book.osis, 'osis', [book.osis, book.usfm])
    }
    for (const source of extra) {
      this.add(source.osis, source.language, source.names)
      if (source.names[0]) this.setDisplay(source.osis, source.language, source.names[0], true)
    }
  }

  private add(osis: string, language: string, names: string[]): void {
    for (const name of names) {
      const key = bookKey(name)
      if (!key) continue
      const list = this.keys.get(key) ?? []
      if (!list.some((e) => e.osis === osis && e.language === language)) list.push({ osis, language })
      this.keys.set(key, list)
    }
  }

  private setDisplay(osis: string, language: string, name: string, override = false): void {
    const byLang = this.display.get(osis) ?? new Map<string, string>()
    if (override || !byLang.has(language)) byLang.set(language, name)
    this.display.set(osis, byLang)
  }

  /** The book's name in the first of these languages that has one. */
  bookName(osis: string, languages: string[]): string {
    const byLang = this.display.get(osis)
    for (const lang of [...languages, 'en']) {
      const name = byLang?.get(lang)
      if (name) return name
    }
    return osis
  }

  private rank(entry: Entry, languages: string[]): number {
    const i = languages.indexOf(entry.language)
    if (i >= 0) return i
    // Built-in languages the operator did not ask for still beat raw codes.
    return BOOK_NAME_LANGUAGES.includes(entry.language as BookNameLanguage) ? languages.length : languages.length + 1
  }

  /** Books whose names start with what was typed, best first. */
  suggest(typed: string, languages: string[], limit = 8): BookSuggestion[] {
    const q = bookKey(typed)
    if (!q) return []
    const best = new Map<string, number>()
    for (const [key, entries] of this.keys) {
      if (!key.startsWith(q)) continue
      for (const entry of entries) {
        // Exact matches first, then by language, then shorter names.
        const score = (key === q ? 0 : 1000) + this.rank(entry, languages) * 100 + Math.min(key.length, 99)
        if (score < (best.get(entry.osis) ?? Infinity)) best.set(entry.osis, score)
      }
    }
    return [...best.entries()]
      .sort((a, b) => a[1] - b[1] || bookOrder(a[0]) - bookOrder(b[0]))
      .slice(0, limit)
      .map(([osis]) => ({ osis, name: this.bookName(osis, languages) }))
  }

  /** The one book a name means, or null. Falls back to the best prefix match ("Zsol" → Psalms). */
  find(typed: string, languages: string[]): string | null {
    const q = bookKey(typed)
    if (!q) return null
    const exact = this.keys.get(q)
    if (exact?.length) {
      return [...exact].sort((a, b) => this.rank(a, languages) - this.rank(b, languages) || bookOrder(a.osis) - bookOrder(b.osis))[0].osis
    }
    // A single letter is too vague to guess from.
    if (q.replace(/^\d/, '').length < 2) return null
    return this.suggest(typed, languages, 1)[0]?.osis ?? null
  }
}

export type ParseResult =
  | { ok: true; reference: BibleReference; bookText: string }
  | { ok: false; error: string; bookText: string }

type Token = { t: 'num'; v: number } | { t: 'cv' } | { t: 'list' } | { t: 'range' } | { t: 'seg' }

/**
 * Splits "3:16-18,20" into tokens. Chapter and verse may be separated by ":",
 * "," (Hungarian: "3,16"), "." or a space ("Ioan 3 16"). Verse lists then use
 * "," or, after a comma separator, "." (Hungarian: "Mt 5,3.5.7").
 */
function tokenize(numbers: string): Token[] | null {
  const s = numbers.replace(/[–—‒−]/g, '-').trim()
  let cv: string
  if (s.includes(':')) cv = ':'
  else if (/^\d+\s*,\s*\d/.test(s)) cv = ','
  else if (/^\d+\s*\.\s*\d/.test(s)) cv = '.'
  else if (/^\d+\s+\d/.test(s)) cv = ' '
  else cv = ':'
  const list = cv === ',' ? '.' : ','

  const tokens: Token[] = []
  let i = 0
  let usedSpaceCv = false
  while (i < s.length) {
    const ch = s[i]
    if (/\d/.test(ch)) {
      let j = i
      while (j < s.length && /\d/.test(s[j])) j++
      tokens.push({ t: 'num', v: Number(s.slice(i, j)) })
      i = j
      continue
    }
    if (/\s/.test(ch)) {
      let j = i
      while (j < s.length && /\s/.test(s[j])) j++
      // "Ioan 3 16": the first space between two numbers separates chapter and verse.
      const between = tokens.at(-1)?.t === 'num' && /\d/.test(s[j] ?? '')
      if (cv === ' ' && between && !usedSpaceCv) {
        tokens.push({ t: 'cv' })
        usedSpaceCv = true
      }
      i = j
      continue
    }
    if (ch === cv) tokens.push({ t: 'cv' })
    else if (ch === list) tokens.push({ t: 'list' })
    else if (ch === '-') tokens.push({ t: 'range' })
    else if (ch === ';') {
      tokens.push({ t: 'seg' })
      usedSpaceCv = false
    } else if (/[a-z]/i.test(ch) && tokens.at(-1)?.t === 'num') {
      // "16a", "16b": half verses show the whole verse.
    } else return null
    i++
  }
  return tokens
}

function parseNumbers(numbers: string): VerseRange[] | string {
  const tokens = tokenize(numbers)
  if (!tokens || tokens.length === 0) return 'Add a chapter, for example “3” or “3:16”.'
  const ranges: VerseRange[] = []
  let i = 0
  const peek = (offset = 0): Token | undefined => tokens[i + offset]
  const num = (): number | null => {
    const tok = tokens[i]
    if (tok?.t !== 'num') return null
    i++
    return tok.v
  }

  while (i < tokens.length) {
    const chapter = num()
    if (chapter === null) return 'Could not read the chapter number.'
    if (peek()?.t !== 'cv') {
      // Whole chapters: "23" or "3-4".
      let endChapter = chapter
      if (peek()?.t === 'range') {
        i++
        const end = num()
        if (end === null) return 'The chapter range is incomplete.'
        endChapter = end
      }
      ranges.push({ startChapter: chapter, startVerse: null, endChapter, endVerse: null })
    } else {
      i++ // cv
      let current = chapter
      for (;;) {
        // A list item that starts a new chapter: "3:16, 4:1".
        if (peek()?.t === 'num' && peek(1)?.t === 'cv') {
          current = (tokens[i] as { v: number }).v
          i += 2
        }
        const start = num()
        if (start === null) return 'Could not read the verse number.'
        let endChapter = current
        let endVerse = start
        if (peek()?.t === 'range') {
          i++
          const a = num()
          if (a === null) return 'The verse range is incomplete.'
          if (peek()?.t === 'cv') {
            // Across chapters: "3:16-4:2".
            i++
            const b = num()
            if (b === null) return 'The verse range is incomplete.'
            endChapter = a
            endVerse = b
          } else endVerse = a
        }
        if (endChapter < current || (endChapter === current && endVerse < start)) return 'The range ends before it starts.'
        ranges.push({ startChapter: current, startVerse: start, endChapter, endVerse })
        current = endChapter
        if (peek()?.t !== 'list') break
        i++
      }
    }
    if (i < tokens.length) {
      if (peek()?.t !== 'seg') return 'Could not read the reference.'
      i++
    }
  }
  return ranges
}

const referencePattern = /^\s*((?:[1-3]\.?\s*)|(?:(?:III|II|I)(?:\.\s*|\s+)))?(\p{L}[^\d]*?)[\s.]*(\d[\s\S]*)?$/iu

/**
 * Reads a reference typed in any of the church's languages:
 * "Jn 3:16", "Zsolt 23", "1Móz 1,1-3", "Ioan 3 16-18", "Csel 2:1-4.", "I. Kor 13", "Mt 5,3.5.7".
 * A book without a chapter opens chapter 1.
 */
export function parseReference(input: string, index: BookIndex, languages: string[]): ParseResult {
  const m = referencePattern.exec(input.trim())
  if (!m) return { ok: false, error: 'Type a book and chapter, for example “Jn 3:16”.', bookText: input.trim() }
  const bookText = `${m[1] ?? ''}${m[2]}`.trim()
  const book = index.find(bookText, languages)
  if (!book) return { ok: false, error: `No book called “${bookText}”.`, bookText }
  const numbers = (m[3] ?? '').replace(/[\s.]+$/, '')
  if (!numbers) {
    return { ok: true, bookText, reference: { book, ranges: [{ startChapter: 1, startVerse: null, endChapter: 1, endVerse: null }] } }
  }
  const ranges = parseNumbers(numbers)
  if (typeof ranges === 'string') return { ok: false, error: ranges, bookText }
  return { ok: true, bookText, reference: { book, ranges } }
}

/** Hungarian writes "3,16"; Romanian and English write "3:16". */
export function chapterVerseSeparator(language: string): string {
  return language === 'hu' ? ',' : ':'
}

/** The numbers part of a reference: "3:16–18, 20" or Hungarian "3,16–18.20". */
export function formatRanges(ranges: VerseRange[], language: string): string {
  const cv = chapterVerseSeparator(language)
  const listSep = language === 'hu' ? '.' : ', '
  const parts: string[] = []
  let lastChapter: number | null = null
  for (const r of ranges) {
    if (r.startVerse === null) {
      parts.push(r.endChapter !== r.startChapter ? `${r.startChapter}–${r.endChapter}` : `${r.startChapter}`)
      lastChapter = null
      continue
    }
    const sameChapter = r.endChapter === r.startChapter
    const end = r.endVerse === null ? '' : sameChapter ? (r.endVerse !== r.startVerse ? `–${r.endVerse}` : '') : `–${r.endChapter}${cv}${r.endVerse}`
    const continues = lastChapter === r.startChapter && parts.length > 0
    if (continues) parts[parts.length - 1] += `${listSep}${r.startVerse}${end}`
    else parts.push(`${r.startChapter}${cv}${r.startVerse}${end}`)
    lastChapter = r.endChapter
  }
  return parts.join('; ')
}

export function formatReference(reference: BibleReference, bookName: string, language: string): string {
  return `${bookName} ${formatRanges(reference.ranges, language)}`
}

/** Index order of a verse, for range queries: chapter 3 verse 16 → 3016. */
export function verseKey(chapter: number, verse: number): number {
  return chapter * 1000 + verse
}

/** The [from, to] verse keys a range covers. */
export function rangeKeys(range: VerseRange): [number, number] {
  return [verseKey(range.startChapter, range.startVerse ?? 0), verseKey(range.endChapter, range.endVerse ?? 999)]
}

/** Builds the tightest reference that covers a list of verses, merging consecutive ones. */
export function referenceFromVerses(book: string, verses: { chapter: number; verse: number }[]): BibleReference {
  const sorted = [...verses].sort((a, b) => verseKey(a.chapter, a.verse) - verseKey(b.chapter, b.verse))
  const ranges: VerseRange[] = []
  for (const v of sorted) {
    const last = ranges.at(-1)
    if (last && last.endChapter === v.chapter && last.endVerse !== null && v.verse === last.endVerse + 1) last.endVerse = v.verse
    else ranges.push({ startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })
  }
  return { book, ranges }
}

export function isKnownBook(osis: string): boolean {
  return BOOKS_BY_OSIS.has(osis)
}
