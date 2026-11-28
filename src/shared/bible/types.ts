/** A run of verses inside one book. A null verse means "the whole chapter" (start) or "to the end of the chapter" (end). */
export interface VerseRange {
  startChapter: number
  startVerse: number | null
  endChapter: number
  endVerse: number | null
}

/** A parsed reference such as "Jn 3:16-18, 21" or "Zsolt 23". */
export interface BibleReference {
  /** OSIS book code, e.g. "John". */
  book: string
  ranges: VerseRange[]
}

export interface TranslationBook {
  osis: string
  /** The translation's own name for the book, e.g. "János" or "Ioan". */
  name: string
  short: string
  chapters: number
}

export interface Translation {
  id: string
  name: string
  /** Short label shown next to references, e.g. "KJV", "RÚF", "VDC". */
  abbrev: string
  /** ISO 639-1 code: hu, ro, en … */
  language: string
  copyright: string
  /** Where it came from: "Zefania XML", "OSIS", "USFM", "OpenSong". */
  format: string
  sourceFile: string
  importedAt: string
  verseCount: number
  books: TranslationBook[]
}

export interface Verse {
  book: string
  chapter: number
  verse: number
  text: string
}

export interface Passage {
  translationId: string
  verses: Verse[]
}

export interface SearchHit {
  book: string
  chapter: number
  verse: number
  text: string
}

export type ScriptureLayout = 'columns' | 'stacked'

export interface BiblePrefs {
  /** Translations shown together, primary first. Up to three. */
  selected: string[]
  /** Side by side or one above the other, when more than one translation is shown. */
  layout: ScriptureLayout
  /** 0 = fit as many as look good on one slide. */
  versesPerSlide: number
}

export const defaultBiblePrefs: BiblePrefs = { selected: [], layout: 'columns', versesPerSlide: 0 }

export const MAX_PARALLEL = 3

/** What the importer found, shown to the operator before saving. */
export interface ImportPreview {
  token: string
  format: string
  files: string[]
  name: string
  abbrev: string
  language: string
  copyright: string
  bookCount: number
  verseCount: number
  /** e.g. "Genesis 1:1  In the beginning…", to check the text decoded correctly. */
  sample: string
  warnings: string[]
}

export interface ImportMeta {
  name: string
  abbrev: string
  language: string
  copyright: string
}

export type ImportResult =
  | { ok: true; preview: ImportPreview }
  /** error is null when the operator closed the file dialog. */
  | { ok: false; error: string | null }

/** One translation's part of a scripture slide. */
export interface ScriptureColumn {
  abbrev: string
  language: string
  /** "János 3,16–17" in this translation's language. */
  reference: string
  verses: ScriptureVerse[]
}

export interface ScriptureVerse {
  chapter: number
  verse: number
  text: string
  /** Set when a verse is too long for one slide and continues on the next: part index (from 0) and how many parts. */
  part?: { index: number; count: number }
}

/** What a scripture slide draws instead of song lines. */
export interface ScriptureContent {
  layout: ScriptureLayout
  columns: ScriptureColumn[]
}
