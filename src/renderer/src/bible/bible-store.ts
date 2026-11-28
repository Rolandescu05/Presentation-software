import { create } from 'zustand'
import { BOOKS_BY_OSIS, bookOrder } from '@shared/bible/books'
import { BookIndex, formatReference, parseReference, referenceFromVerses, verseKey } from '@shared/bible/reference'
import { MAX_RANGE_CHAPTERS } from '@shared/bible/range'
import { buildScriptureSlides } from '@shared/bible/slides'
import {
  defaultBiblePrefs,
  MAX_PARALLEL,
  type BiblePrefs,
  type BibleReference,
  type ImportMeta,
  type ImportPreview,
  type SearchHit,
  type Translation,
  type Verse
} from '@shared/bible/types'
import { useApp } from '../store'

/** One row of the reader: a verse number and its text in each shown translation. */
export interface ReaderRow {
  chapter: number
  verse: number
  key: number
  texts: string[]
}

interface Reader {
  book: string
  /** Chapters on screen, usually one. */
  chapters: number[]
  rows: ReaderRow[]
}

interface BibleState {
  loaded: boolean
  translations: Translation[]
  prefs: BiblePrefs
  index: BookIndex
  reader: Reader | null
  /** Verse keys picked in the reader (chapter * 1000 + verse). */
  selection: number[]
  /** Last clicked verse, for shift-click ranges. */
  anchor: number | null
  error: string
  search: { query: string; hits: SearchHit[] } | null
  importing: ImportPreview | null
  importError: string
  busy: boolean

  load(): Promise<void>
  shown(): Translation[]
  languages(): string[]
  bookName(translation: Translation | undefined, osis: string): string
  toggleTranslation(id: string): Promise<void>
  setPrefs(patch: Partial<BiblePrefs>): Promise<void>
  go(input: string): Promise<boolean>
  /** Opens the chapters a reference touches and selects its verses. */
  openReference(reference: BibleReference): Promise<boolean>
  /** Last verse of each chapter of a book in the main translation, cached. */
  verseCounts(book: string): Promise<number[]>
  openChapter(book: string, chapter: number, select?: number[]): Promise<void>
  stepChapter(delta: 1 | -1): Promise<void>
  clickVerse(key: number, mode: 'single' | 'range' | 'toggle'): void
  selectAll(): void
  runSearch(query: string): Promise<void>
  closeSearch(): void
  pickImport(): Promise<void>
  importPaths(paths: string[]): Promise<void>
  commitImport(meta: ImportMeta): Promise<void>
  cancelImport(): void
  updateTranslation(id: string, meta: Partial<ImportMeta>): Promise<void>
  removeTranslation(id: string): Promise<void>
}

function buildIndex(translations: Translation[]): BookIndex {
  return new BookIndex(
    translations.flatMap((t) =>
      t.books.map((b) => ({ osis: b.osis, language: t.language, names: [b.name, b.short].filter(Boolean) }))
    )
  )
}

let loading: Promise<void> | null = null
/** Verse counts by translation id and book. Ids are never reused, so entries never go stale. */
const verseCountCache = new Map<string, Promise<number[]>>()

export const useBible = create<BibleState>((set, get) => ({
  loaded: false,
  translations: [],
  prefs: defaultBiblePrefs,
  index: new BookIndex(),
  reader: null,
  selection: [],
  anchor: null,
  error: '',
  search: null,
  importing: null,
  importError: '',
  busy: false,

  async load() {
    loading ??= (async () => {
      const [translations, prefs] = await Promise.all([window.bible.list(), window.bible.getPrefs()])
      // First run with translations: show the first one.
      const selected = prefs.selected.length || translations.length === 0 ? prefs.selected : [translations[0].id]
      set({ translations, prefs: { ...prefs, selected }, index: buildIndex(translations), loaded: true })
    })().finally(() => {
      loading = null
    })
    return loading
  },

  shown() {
    const { translations, prefs } = get()
    return prefs.selected.map((id) => translations.find((t) => t.id === id)).filter((t): t is Translation => !!t)
  },

  languages() {
    const langs = get()
      .shown()
      .map((t) => t.language)
      .filter(Boolean)
    return [...new Set([...langs, 'hu', 'ro', 'en'])]
  },

  bookName(translation, osis) {
    const own = translation?.books.find((b) => b.osis === osis)?.name
    if (own) return own
    return get().index.bookName(osis, translation?.language ? [translation.language] : get().languages())
  },

  async toggleTranslation(id) {
    const { prefs } = get()
    // Adding a fourth replaces the last one, so the first (primary) translation stays.
    const selected = prefs.selected.includes(id)
      ? prefs.selected.filter((t) => t !== id)
      : [...prefs.selected.slice(0, MAX_PARALLEL - 1), id]
    await get().setPrefs({ selected })
    const { reader } = get()
    if (reader) await get().openChapter(reader.book, reader.chapters[0], get().selection)
  },

  async setPrefs(patch) {
    const prefs = { ...get().prefs, ...patch }
    set({ prefs })
    set({ prefs: await window.bible.setPrefs(prefs) })
    publish()
  },

  async go(input) {
    const text = input.trim()
    if (!text) return false
    const result = parseReference(text, get().index, get().languages())
    if (!result.ok) {
      // Words without numbers that are not a book: search for them instead.
      if (!/\d/.test(text) && text.length >= 3) {
        await get().runSearch(text)
        return true
      }
      set({ error: result.error })
      return false
    }
    return get().openReference(result.reference)
  },

  async openReference(reference) {
    const first = reference.ranges[0]
    const last = reference.ranges[reference.ranges.length - 1]
    const shown = get().shown()
    if (shown.length === 0) {
      set({ error: 'Import a translation first.' })
      return false
    }
    const primary = shown[0]
    const book = primary.books.find((b) => b.osis === reference.book)
    if (!book) {
      set({ error: `${primary.abbrev} does not include ${get().bookName(primary, reference.book)}.` })
      return false
    }
    if (first.startChapter > book.chapters) {
      set({ error: `${get().bookName(primary, reference.book)} has ${book.chapters} chapters.` })
      return false
    }
    // Load every chapter the reference touches, then select its verses.
    const chapters: number[] = []
    for (let c = first.startChapter; c <= Math.min(last.endChapter, book.chapters) && chapters.length < MAX_RANGE_CHAPTERS; c++) chapters.push(c)
    const [passage] = await window.bible.passage([primary.id], reference)
    const keys = passage.verses.map((v) => verseKey(v.chapter, v.verse))
    if (keys.length === 0) {
      set({ error: 'Those verses are not in this translation.' })
      return false
    }
    set({ error: '', search: null })
    await loadReader(reference.book, chapters, keys)
    return true
  },

  async verseCounts(book) {
    const primary = get().shown()[0]
    if (!primary) return []
    const key = `${primary.id}:${book}`
    let counts = verseCountCache.get(key)
    if (!counts) {
      counts = window.bible.verseCounts(primary.id, book)
      verseCountCache.set(key, counts)
      counts.catch(() => verseCountCache.delete(key))
    }
    return counts
  },

  async openChapter(book, chapter, select = []) {
    set({ error: '' })
    await loadReader(book, [chapter], select)
  },

  async stepChapter(delta) {
    const { reader } = get()
    const primary = get().shown()[0]
    if (!reader || !primary) return
    const books = primary.books
    const i = books.findIndex((b) => b.osis === reader.book)
    let chapter = (delta === 1 ? reader.chapters[reader.chapters.length - 1] : reader.chapters[0]) + delta
    let book = books[i]
    if (chapter < 1) {
      book = books[i - 1]
      if (!book) return
      chapter = book.chapters
    } else if (chapter > book.chapters) {
      book = books[i + 1]
      if (!book) return
      chapter = 1
    }
    await get().openChapter(book.osis, chapter)
  },

  clickVerse(key, mode) {
    const { selection, anchor, reader } = get()
    let next: number[]
    if (mode === 'toggle') next = selection.includes(key) ? selection.filter((k) => k !== key) : [...selection, key]
    else if (mode === 'range' && anchor !== null && reader) {
      const [a, b] = anchor < key ? [anchor, key] : [key, anchor]
      next = reader.rows.filter((r) => r.key >= a && r.key <= b).map((r) => r.key)
    } else next = [key]
    set({ selection: next.sort((a, b) => a - b), anchor: mode === 'range' ? anchor : key })
    publish()
  },

  selectAll() {
    const { reader } = get()
    if (!reader) return
    set({ selection: reader.rows.map((r) => r.key), anchor: null })
    publish()
  },

  async runSearch(query) {
    const primary = get().shown()[0]
    if (!primary || !query.trim()) return
    const hits = await window.bible.search(primary.id, query)
    set({ search: { query, hits }, error: hits.length ? '' : `No verses with “${query}” in ${primary.abbrev}.` })
  },

  closeSearch: () => set({ search: null }),

  async pickImport() {
    set({ busy: true, importError: '' })
    try {
      const result = await window.bible.pickImport()
      if (result.ok) set({ importing: result.preview })
      else if (result.error) set({ importError: result.error })
    } finally {
      set({ busy: false })
    }
  },

  async importPaths(paths) {
    if (paths.length === 0) return
    set({ busy: true, importError: '' })
    try {
      const result = await window.bible.importPaths(paths)
      if (result.ok) set({ importing: result.preview })
      else if (result.error) set({ importError: result.error })
    } finally {
      set({ busy: false })
    }
  },

  async commitImport(meta) {
    const preview = get().importing
    if (!preview) return
    set({ busy: true })
    try {
      const saved = await window.bible.commitImport(preview.token, meta)
      const translations = await window.bible.list()
      set({ translations, index: buildIndex(translations), importing: null })
      if (get().prefs.selected.length < MAX_PARALLEL) await get().setPrefs({ selected: [...get().prefs.selected, saved.id] })
      if (!get().reader) await get().go(saved.language === 'hu' ? 'Jn 3,16' : 'Jn 3:16')
    } catch (err) {
      set({ importError: err instanceof Error ? err.message : String(err), importing: null })
    } finally {
      set({ busy: false })
    }
  },

  cancelImport() {
    const preview = get().importing
    if (preview) void window.bible.cancelImport(preview.token)
    set({ importing: null })
  },

  async updateTranslation(id, meta) {
    await window.bible.update(id, meta)
    const translations = await window.bible.list()
    set({ translations, index: buildIndex(translations) })
    publish()
  },

  async removeTranslation(id) {
    await window.bible.remove(id)
    const [translations, prefs] = await Promise.all([window.bible.list(), window.bible.getPrefs()])
    set({ translations, prefs, index: buildIndex(translations) })
    const { reader } = get()
    if (reader && get().shown().length) await get().openChapter(reader.book, reader.chapters[0], get().selection)
    else set({ reader: null, selection: [] })
  }
}))

/** Loads chapters in every shown translation and lines the verses up by number. */
async function loadReader(book: string, chapters: number[], select: number[]): Promise<void> {
  const { shown } = useBible.getState()
  const translations = shown()
  if (translations.length === 0) return
  const reference = {
    book,
    ranges: [{ startChapter: chapters[0], startVerse: null, endChapter: chapters[chapters.length - 1], endVerse: null }]
  }
  const passages = await window.bible.passage(
    translations.map((t) => t.id),
    reference
  )
  const maps = passages.map((p) => new Map(p.verses.map((v) => [verseKey(v.chapter, v.verse), v.text])))
  const primary = passages[0]?.verses ?? []
  const rows: ReaderRow[] = primary.map((v) => {
    const key = verseKey(v.chapter, v.verse)
    return { chapter: v.chapter, verse: v.verse, key, texts: maps.map((m) => m.get(key) ?? '') }
  })
  const valid = new Set(rows.map((r) => r.key))
  useBible.setState({
    reader: { book, chapters, rows },
    selection: select.filter((k) => valid.has(k)),
    anchor: select[0] ?? null
  })
  publish()
}

/** Builds slides from the selected verses and puts them on the grid, ready to preview and send live. */
function publish(): void {
  const state = useBible.getState()
  const { reader, selection, prefs } = state
  const translations = state.shown()
  if (!reader || selection.length === 0 || translations.length === 0) return
  const chosen = new Set(selection)
  const rows = reader.rows.filter((r) => chosen.has(r.key))
  const passages = translations.map((t, i) => ({
    abbrev: t.abbrev,
    language: t.language,
    bookName: state.bookName(t, reader.book),
    verses: rows.map((r): Verse => ({ book: reader.book, chapter: r.chapter, verse: r.verse, text: r.texts[i] ?? '' }))
  }))
  // Verses missing from the first translation's numbering are simply skipped.
  passages[0].verses = passages[0].verses.filter((v) => v.text)
  const slides = buildScriptureSlides(reader.book, passages, prefs)
  if (slides.length === 0) return
  const ref = referenceFromVerses(reader.book, rows)
  const primary = translations[0]
  const title = `${formatReference(ref, state.bookName(primary, reader.book), primary.language)} · ${translations.map((t) => t.abbrev).join(' / ')}`
  const id = `bible:${reader.book}:${selection.join('.')}:${translations.map((t) => t.id).join('+')}:${prefs.layout}:${prefs.versesPerSlide}`
  const app = useApp.getState()
  if (app.selected?.id === id) return
  useApp.setState({ selected: { id, title, slides }, previewIndex: 0 })
}

/** Books of the primary translation in canonical order, grouped by testament. */
export function bookGroups(translation: Translation | undefined): { label: string; books: Translation['books'] }[] {
  if (!translation) return []
  const books = [...translation.books].sort((a, b) => bookOrder(a.osis) - bookOrder(b.osis))
  const part = (t: string): Translation['books'] => books.filter((b) => (BOOKS_BY_OSIS.get(b.osis)?.testament ?? 'dc') === t)
  return [
    { label: 'Old Testament', books: part('ot') },
    { label: 'New Testament', books: part('nt') },
    { label: 'Deuterocanonical', books: part('dc') }
  ].filter((g) => g.books.length > 0)
}
