import { BOOKS_BY_OSIS, bookByProtestantNumber, normaliseLanguage } from '@shared/bible/books'
import { BookIndex } from '@shared/bible/reference'
import { cleanVerse, walkXml, type ParsedBible, type ParsedBook } from './common'

const nameIndex = new BookIndex()
const nameLanguages = ['hu', 'ro', 'en']

/** Finds the OSIS code for a book a file names in its own words. */
function bookFromName(...names: (string | undefined)[]): string | null {
  for (const name of names) {
    if (!name?.trim()) continue
    const osis = nameIndex.find(name, nameLanguages)
    if (osis) return osis
  }
  return null
}

function addVerse(book: ParsedBook, chapter: number, verse: number, text: string): void {
  const clean = cleanVerse(text)
  if (!clean || !(chapter > 0) || !(verse > 0)) return
  const last = book.verses.at(-1)
  // Some files repeat a verse number for a second paragraph: keep it as one verse.
  if (last && last.chapter === chapter && last.verse === verse) last.text = `${last.text} ${clean}`
  else book.verses.push({ chapter, verse, text: clean })
}

function emptyBible(format: string): ParsedBible {
  return { format, name: '', abbrev: '', language: '', copyright: '', books: [], warnings: [] }
}

/**
 * Zefania XML: <XMLBIBLE><BIBLEBOOK bnumber="1" bname="Genesis"><CHAPTER cnumber="1"><VERS vnumber="1">…
 * Books 1-66 are numbered in Protestant order; others are matched by name.
 */
export function parseZefania(xml: string): ParsedBible {
  const bible = emptyBible('Zefania XML')
  let info: string | null = null
  let infoText = ''
  let book: ParsedBook | null = null
  let chapter = 0
  let verse = 0
  let verseText: string | null = null
  let skip = 0
  const unknown = new Set<string>()

  walkXml(xml, {
    open(name, a, selfClosing) {
      if (skip > 0) {
        if (!selfClosing) skip++
        return
      }
      switch (name) {
        case 'xmlbible':
          bible.name = a.biblename ?? ''
          return
        case 'information':
          info = ''
          return
        case 'biblebook': {
          const n = Number(a.bnumber)
          const osis = (n <= 66 ? bookByProtestantNumber(n)?.osis : null) ?? bookFromName(a.bname, a.bsname)
          if (!osis) {
            unknown.add(a.bname || a.bnumber || '?')
            book = null
            return
          }
          book = { osis, name: a.bname ?? '', short: a.bsname ?? '', verses: [] }
          bible.books.push(book)
          return
        }
        case 'chapter':
          chapter = Number(a.cnumber)
          return
        case 'vers':
          verse = Number(a.vnumber)
          verseText = ''
          return
        case 'note':
        case 'xref':
        case 'caption':
        case 'remark':
          if (!selfClosing) skip = 1
          return
        case 'br':
          if (verseText !== null) verseText += ' '
          return
        default:
          if (info !== null && !selfClosing) {
            info = name
            infoText = ''
          }
      }
    },
    close(name) {
      if (skip > 0) {
        skip--
        return
      }
      if (name === 'vers') {
        if (book && verseText !== null) addVerse(book, chapter, verse, verseText)
        verseText = null
      } else if (name === 'information') info = null
      else if (info) {
        const value = infoText.trim()
        if (info === 'title' && value && !bible.name) bible.name = value
        else if (info === 'identifier' && value) bible.abbrev = value
        else if (info === 'language' && value) bible.language = normaliseLanguage(value)
        else if (info === 'rights' && value) bible.copyright = value
        info = ''
      }
    },
    text(t) {
      if (skip > 0) return
      if (verseText !== null) verseText += t
      else if (info) infoText += t
    }
  })

  if (unknown.size) bible.warnings.push(`Skipped books the app does not know: ${[...unknown].join(', ')}.`)
  return bible
}

/** "KJV:Gen.1.1 Gen.1.2" → ["Gen", 1, 1] */
function osisRef(id: string | undefined): [string, number, number] | null {
  const first = id?.trim().split(/\s+/)[0]
  if (!first) return null
  const parts = first.replace(/^[^:]*:/, '').split('.')
  return [parts[0], Number(parts[1] ?? 0), Number(parts[2] ?? 0)]
}

/**
 * OSIS XML, as published by CrossWire and others. Handles both verse styles:
 * containers (<verse osisID="Gen.1.1">text</verse>) and milestones
 * (<verse sID="Gen.1.1"/>text<verse eID="Gen.1.1"/>).
 */
export function parseOsis(xml: string): ParsedBible {
  const bible = emptyBible('OSIS')
  const books = new Map<string, ParsedBook>()
  const unknown = new Set<string>()
  let inHeader = false
  let headerField: string | null = null
  let headerText = ''
  let currentBookDiv: string | null = null
  /** The first <title> of a book div is the book's name; later titles are headings. */
  let titleCapture: { text: string; short: string } | null = null
  let bookTitled = false
  let verse: { book: string; chapter: number; verse: number; container: boolean } | null = null
  let verseText = ''
  let skip = 0

  const bookFor = (osis: string): ParsedBook | null => {
    if (!BOOKS_BY_OSIS.has(osis)) {
      unknown.add(osis)
      return null
    }
    let book = books.get(osis)
    if (!book) {
      book = { osis, name: '', short: '', verses: [] }
      books.set(osis, book)
      bible.books.push(book)
    }
    return book
  }

  const finishVerse = (): void => {
    if (!verse) return
    const book = bookFor(verse.book)
    if (book) addVerse(book, verse.chapter, verse.verse, verseText)
    verse = null
    verseText = ''
  }

  walkXml(xml, {
    open(name, a, selfClosing) {
      if (skip > 0) {
        if (!selfClosing) skip++
        return
      }
      if (name === 'osistext') {
        if (a.lang) bible.language = normaliseLanguage(a.lang)
        if (a.osisidwork) bible.abbrev = a.osisidwork
        return
      }
      if (name === 'header') {
        inHeader = true
        return
      }
      if (inHeader) {
        if (['title', 'language', 'rights', 'identifier'].includes(name)) {
          headerField = name
          headerText = ''
        }
        return
      }
      if (name === 'div' && a.type === 'book' && a.osisid) {
        currentBookDiv = osisRef(a.osisid)?.[0] ?? null
        bookTitled = false
        return
      }
      if (name === 'verse') {
        if (a.eid) {
          finishVerse()
          return
        }
        const ref = osisRef(a.sid ?? a.osisid)
        if (!ref) return
        finishVerse()
        verse = { book: ref[0], chapter: ref[1], verse: ref[2], container: !selfClosing && !a.sid }
        return
      }
      if (name === 'chapter' && a.eid) {
        finishVerse()
        return
      }
      if (name === 'title' && currentBookDiv && !verse && !bookTitled && !selfClosing && (a.type === 'main' || !a.type)) {
        titleCapture = { text: '', short: a.short ?? '' }
        bookTitled = true
        return
      }
      if (['note', 'title', 'milestone'].includes(name) || (name === 'div' && a.type === 'colophon')) {
        if (!selfClosing) skip = 1
        return
      }
      if (['lb', 'l', 'lg', 'p'].includes(name) && verse) verseText += ' '
    },
    close(name) {
      if (skip > 0) {
        skip--
        return
      }
      if (inHeader) {
        if (name === 'header') inHeader = false
        else if (headerField === name) {
          const value = headerText.trim()
          if (name === 'title' && value && !bible.name) bible.name = value
          if (name === 'language' && value && !bible.language) bible.language = normaliseLanguage(value)
          if (name === 'rights' && value && !bible.copyright) bible.copyright = value
          if (name === 'identifier' && value && !bible.abbrev) bible.abbrev = value
          headerField = null
        }
        return
      }
      if (name === 'title' && titleCapture && currentBookDiv) {
        const book = bookFor(currentBookDiv)
        const text = cleanVerse(titleCapture.text)
        if (book && !book.name) book.name = titleCapture.short || (text.length <= 30 ? text : '')
        titleCapture = null
        return
      }
      if (name === 'verse' && verse?.container) finishVerse()
      else if (['l', 'lg', 'p'].includes(name) && verse) verseText += ' '
    },
    text(t) {
      if (skip > 0) return
      if (inHeader) {
        if (headerField) headerText += t
        return
      }
      if (titleCapture) titleCapture.text += t
      if (verse) verseText += t
    }
  })
  finishVerse()

  if (unknown.size) bible.warnings.push(`Skipped books the app does not know: ${[...unknown].join(', ')}.`)
  return bible
}

/**
 * OpenSong XML: <bible><b n="Genesis"><c n="1"><v n="1">…
 * Books are matched by name; a file with exactly 66 books is matched by position.
 */
export function parseOpenSong(xml: string): ParsedBible {
  const bible = emptyBible('OpenSong')
  const raw: { name: string; verses: ParsedBook['verses'] }[] = []
  let current: (typeof raw)[number] | null = null
  let chapter = 0
  let verse = 0
  let text: string | null = null

  walkXml(xml, {
    open(name, a) {
      if (name === 'bible' && a.n) bible.name = a.n
      if (name === 'b') {
        current = { name: a.n ?? '', verses: [] }
        raw.push(current)
      } else if (name === 'c') chapter = Number(a.n)
      else if (name === 'v') {
        verse = Number(a.n)
        text = ''
      }
    },
    close(name) {
      if (name === 'v' && current && text !== null) {
        const clean = cleanVerse(text)
        if (clean && chapter > 0 && verse > 0) current.verses.push({ chapter, verse, text: clean })
        text = null
      }
    },
    text(t) {
      if (text !== null) text += t
    }
  })

  const byPosition = raw.length === 66
  const unknown: string[] = []
  raw.forEach((b, i) => {
    const osis = bookFromName(b.name) ?? (byPosition ? bookByProtestantNumber(i + 1)?.osis : null)
    if (!osis) unknown.push(b.name)
    else bible.books.push({ osis, name: b.name, short: '', verses: b.verses })
  })
  if (unknown.length) bible.warnings.push(`Skipped books the app could not match: ${unknown.join(', ')}.`)
  return bible
}

