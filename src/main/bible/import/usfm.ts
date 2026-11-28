import { BOOKS_BY_USFM } from '@shared/bible/books'
import { cleanVerse, type ParsedBible, type ParsedBook } from './common'

/** Markers whose text is a heading, title or note, not part of any verse. */
const nonVerseText = new Set([
  'id', 'ide', 'h', 'toc1', 'toc2', 'toc3', 'toca1', 'toca2', 'toca3', 'rem', 'sts', 'usfm', 'restore',
  'mt', 'mt1', 'mt2', 'mt3', 'mt4', 'mte', 'mte1', 'mte2', 'imt', 'imt1', 'imt2', 'is', 'is1', 'is2', 'ip', 'ipi',
  'im', 'imi', 'ipq', 'imq', 'ipr', 'iq', 'iq1', 'iq2', 'ib', 'ili', 'ili1', 'ili2', 'iot', 'io', 'io1', 'io2', 'iex', 'ie',
  'ms', 'ms1', 'ms2', 'ms3', 'mr', 's', 's1', 's2', 's3', 's4', 'sr', 'r', 'd', 'sp', 'sd', 'sd1', 'sd2', 'cl', 'cd', 'periph', 'lit'
])

/**
 * USFM, the format Bible translators use (eBible.org, Paratext, Digital Bible Library).
 * Usually one file per book. Footnotes, cross-references and headings are left out.
 */
export function parseUsfm(texts: { name: string; text: string }[]): ParsedBible {
  const bible: ParsedBible = { format: 'USFM', name: '', abbrev: '', language: '', copyright: '', books: [], warnings: [] }
  const unknown = new Set<string>()
  const books = new Map<string, ParsedBook>()

  for (const file of texts) {
    const cleaned = file.text
      .replace(/\r\n?/g, '\n')
      // Footnotes, cross-references, figures and alternate numbers, with their contents.
      .replace(/\\(f|fe|ef|x|ex|fig|va|vp|ca|cp|rq)\s[\s\S]*?\\\1\*/g, ' ')
      // \w word|lemma="…"\w* → word, and attributes on any other character marker.
      .replace(/\|[^\\\n]*?(?=\\\+?[a-z][a-z0-9]*\*)/g, '')
      // Closing character markers: \add*, \+nd*, \wj*
      .replace(/\\\+?[a-z][a-z0-9]*\*/g, '')
      // \cp and \vp without closing markers at line level.
      .replace(/\\(cp|ca)\s+\S+/g, ' ')

    let book = null as ParsedBook | null
    let chapter = 0
    let verse = 0
    let verseText: string | null = null
    let headingName = ''

    const flush = (): void => {
      if (book && verseText !== null && chapter > 0 && verse > 0) {
        const text = cleanVerse(verseText)
        const last = book.verses.at(-1)
        if (text && last && last.chapter === chapter && last.verse === verse) last.text = `${last.text} ${text}`
        else if (text) book.verses.push({ chapter, verse, text })
      }
      verseText = null
    }

    const markerPattern = /\\(\+?[a-z][a-z0-9-]*)(?:\s|$)/g
    let match: RegExpExecArray | null
    let cursor = 0
    let marker = ''
    const handle = (mk: string, content: string): void => {
      const name = mk.replace(/^\+/, '')
      if (name === 'id') {
        flush()
        const code = content.trim().split(/\s+/)[0]?.toUpperCase() ?? ''
        const info = BOOKS_BY_USFM.get(code)
        if (!info) {
          if (!['FRT', 'BAK', 'OTH', 'INT', 'CNC', 'GLO', 'TDX', 'NDX', 'TOP'].includes(code) && code) unknown.add(code)
          book = null
          return
        }
        book = books.get(info.osis) ?? null
        if (!book) {
          book = { osis: info.osis, name: '', short: '', verses: [] }
          books.set(info.osis, book)
          bible.books.push(book)
        }
        chapter = 0
        verse = 0
        return
      }
      if (!book) return
      if (name === 'h' || name === 'toc2' || name === 'toc1' || name === 'toc3') {
        const value = content.trim()
        if (name === 'h' && value) book.name = value
        else if (name === 'toc2' && value && !book.name) book.name = value
        else if (name === 'toc1' && value) headingName = headingName || value
        else if (name === 'toc3' && value) book.short = value
        return
      }
      if (name === 'c') {
        flush()
        chapter = Number(content.trim().split(/\s+/)[0])
        verse = 0
        return
      }
      if (name === 'v') {
        flush()
        const m = /^(\d+)[a-z]?(?:-\d+[a-z]?)?\s*([\s\S]*)$/.exec(content.trimStart())
        if (!m) return
        verse = Number(m[1])
        verseText = m[2]
        return
      }
      if (nonVerseText.has(name)) return
      // Paragraph, poetry and character markers: the text carries on in the current verse.
      if (verseText !== null) verseText += ` ${content}`
    }

    while ((match = markerPattern.exec(cleaned))) {
      const content = cleaned.slice(cursor, match.index)
      if (marker) handle(marker, content)
      marker = match[1]
      cursor = match.index + match[0].length
    }
    if (marker) handle(marker, cleaned.slice(cursor))
    flush()
    if (book && !book.name && headingName) book.name = headingName
  }

  if (unknown.size) bible.warnings.push(`Skipped books the app does not know: ${[...unknown].join(', ')}.`)
  return bible
}
