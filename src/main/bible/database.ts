import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import { BOOKS_BY_OSIS, bookOrder } from '@shared/bible/books'
import { rangeKeys } from '@shared/bible/reference'
import {
  defaultBiblePrefs,
  MAX_PARALLEL,
  type BiblePrefs,
  type BibleReference,
  type ImportMeta,
  type Passage,
  type SearchHit,
  type Translation,
  type TranslationBook,
  type Verse
} from '@shared/bible/types'
import type { ParsedBible } from './import'

export type BibleDb = Database.Database

/**
 * Bibles live in their own file, bibles.sqlite, next to library.sqlite. They
 * are large, re-importable reference data, so keeping them apart keeps the
 * song library small to back up and lets each file migrate on its own.
 */
const migrations: string[] = [
  `
  CREATE TABLE translations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    abbrev TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT '',
    copyright TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL DEFAULT '',
    source_file TEXT NOT NULL DEFAULT '',
    imported_at TEXT NOT NULL DEFAULT (datetime('now')),
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE books (
    translation_id TEXT NOT NULL REFERENCES translations(id) ON DELETE CASCADE,
    osis TEXT NOT NULL,
    name TEXT NOT NULL,
    short TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL,
    chapters INTEGER NOT NULL,
    PRIMARY KEY (translation_id, osis)
  );

  CREATE TABLE verses (
    id INTEGER PRIMARY KEY,
    translation_id TEXT NOT NULL REFERENCES translations(id) ON DELETE CASCADE,
    book TEXT NOT NULL,
    chapter INTEGER NOT NULL,
    verse INTEGER NOT NULL,
    vkey INTEGER NOT NULL,
    text TEXT NOT NULL
  );
  CREATE UNIQUE INDEX idx_verses_ref ON verses(translation_id, book, vkey);

  -- Accent-insensitive full-text search: "aldott" finds "Áldott", "viata" finds "viață".
  CREATE VIRTUAL TABLE verses_fts USING fts5(
    text, content='verses', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `
]

export function openBibleDatabase(file: string): BibleDb {
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  const current = db.pragma('user_version', { simple: true }) as number
  for (let version = current; version < migrations.length; version++) {
    db.transaction(() => {
      db.exec(migrations[version])
      db.pragma(`user_version = ${version + 1}`)
    })()
  }
  return db
}

function fallbackBookName(osis: string, language: string): string {
  const info = BOOKS_BY_OSIS.get(osis)
  if (!info) return osis
  const names = info.names[language as 'hu' | 'ro' | 'en'] ?? info.names.en
  return names.name
}

/** Saves a parsed Bible as a new translation. Runs in one transaction, so a failed import leaves nothing behind. */
export function saveTranslation(db: BibleDb, bible: ParsedBible, meta: ImportMeta, sourceFile: string): Translation {
  const id = randomUUID()
  const language = meta.language.trim().toLowerCase()
  db.transaction(() => {
    const { next } = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM translations').get() as { next: number }
    db.prepare(
      `INSERT INTO translations (id, name, abbrev, language, copyright, format, source_file, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, meta.name.trim(), meta.abbrev.trim(), language, meta.copyright.trim(), bible.format, sourceFile, next)
    const insertBook = db.prepare(
      'INSERT INTO books (translation_id, osis, name, short, sort_order, chapters) VALUES (?, ?, ?, ?, ?, ?)'
    )
    const insertVerse = db.prepare(
      'INSERT OR REPLACE INTO verses (translation_id, book, chapter, verse, vkey, text) VALUES (?, ?, ?, ?, ?, ?)'
    )
    for (const book of bible.books) {
      const chapters = Math.max(...book.verses.map((v) => v.chapter))
      const name = book.name.trim() || fallbackBookName(book.osis, language)
      insertBook.run(id, book.osis, name, book.short.trim(), bookOrder(book.osis), chapters)
      for (const v of book.verses) insertVerse.run(id, book.osis, v.chapter, v.verse, v.chapter * 1000 + v.verse, v.text)
    }
    db.prepare(
      "INSERT INTO verses_fts (rowid, text) SELECT id, text FROM verses WHERE translation_id = ?"
    ).run(id)
  })()
  return getTranslation(db, id)!
}

interface TranslationRow {
  id: string
  name: string
  abbrev: string
  language: string
  copyright: string
  format: string
  sourceFile: string
  importedAt: string
}

const translationColumns = `id, name, abbrev, language, copyright, format, source_file AS sourceFile, imported_at AS importedAt`

function withBooks(db: BibleDb, row: TranslationRow): Translation {
  const books = db
    .prepare('SELECT osis, name, short, chapters FROM books WHERE translation_id = ? ORDER BY sort_order')
    .all(row.id) as TranslationBook[]
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM verses WHERE translation_id = ?').get(row.id) as {
    count: number
  }
  return { ...row, books, verseCount: count }
}

export function listTranslations(db: BibleDb): Translation[] {
  const rows = db.prepare(`SELECT ${translationColumns} FROM translations ORDER BY sort_order, name`).all() as TranslationRow[]
  return rows.map((row) => withBooks(db, row))
}

export function getTranslation(db: BibleDb, id: string): Translation | null {
  const row = db.prepare(`SELECT ${translationColumns} FROM translations WHERE id = ?`).get(id) as TranslationRow | undefined
  return row ? withBooks(db, row) : null
}

export function updateTranslation(db: BibleDb, id: string, meta: Partial<ImportMeta>): Translation | null {
  const current = getTranslation(db, id)
  if (!current) return null
  db.prepare('UPDATE translations SET name = ?, abbrev = ?, language = ?, copyright = ? WHERE id = ?').run(
    (meta.name ?? current.name).trim() || current.name,
    (meta.abbrev ?? current.abbrev).trim() || current.abbrev,
    (meta.language ?? current.language).trim().toLowerCase(),
    (meta.copyright ?? current.copyright).trim(),
    id
  )
  return getTranslation(db, id)
}

export function deleteTranslation(db: BibleDb, id: string): void {
  db.transaction(() => {
    // External-content FTS rows must be removed with the 'delete' command and the old text.
    db.prepare(
      "INSERT INTO verses_fts (verses_fts, rowid, text) SELECT 'delete', id, text FROM verses WHERE translation_id = ?"
    ).run(id)
    db.prepare('DELETE FROM translations WHERE id = ?').run(id)
  })()
  const prefs = getBiblePrefs(db)
  if (prefs.selected.includes(id)) setBiblePrefs(db, { ...prefs, selected: prefs.selected.filter((t) => t !== id) })
}

export function reorderTranslations(db: BibleDb, ids: string[]): void {
  const update = db.prepare('UPDATE translations SET sort_order = ? WHERE id = ?')
  db.transaction(() => ids.forEach((id, i) => update.run(i, id)))()
}

/** The verses a reference covers in one translation, in order. */
export function getPassage(db: BibleDb, translationId: string, reference: BibleReference): Passage {
  const query = db.prepare(
    `SELECT book, chapter, verse, text FROM verses
     WHERE translation_id = ? AND book = ? AND vkey BETWEEN ? AND ? ORDER BY vkey`
  )
  const seen = new Set<number>()
  const verses: Verse[] = []
  for (const range of reference.ranges) {
    const [from, to] = rangeKeys(range)
    for (const v of query.all(translationId, reference.book, from, to) as Verse[]) {
      const key = v.chapter * 1000 + v.verse
      if (seen.has(key)) continue
      seen.add(key)
      verses.push(v)
    }
  }
  return { translationId, verses }
}

/**
 * The highest verse number of each chapter of a book in one translation, indexed by
 * chapter - 1. Chapters the translation lacks are 0. Used by the From/To verse pickers.
 */
export function getVerseCounts(db: BibleDb, translationId: string, book: string): number[] {
  const rows = db
    .prepare('SELECT chapter, MAX(verse) AS last FROM verses WHERE translation_id = ? AND book = ? GROUP BY chapter')
    .all(translationId, book) as { chapter: number; last: number }[]
  const chapters = rows.reduce((n, r) => Math.max(n, r.chapter), 0)
  const counts = new Array<number>(chapters).fill(0)
  for (const r of rows) if (r.chapter >= 1) counts[r.chapter - 1] = r.last
  return counts
}

/** Turns typed words into a safe FTS5 query: every word must appear, the last one as a prefix. */
export function ftsQuery(text: string): string | null {
  const words = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 12)
  if (words.length === 0) return null
  return words.map((w, i) => `"${w.replace(/"/g, '')}"${i === words.length - 1 ? '*' : ''}`).join(' ')
}

export function searchVerses(db: BibleDb, translationId: string, text: string, limit = 100): SearchHit[] {
  const match = ftsQuery(text)
  if (!match) return []
  const hits = db
    .prepare(
      `SELECT v.book, v.chapter, v.verse, v.text FROM verses_fts
       JOIN verses v ON v.id = verses_fts.rowid
       WHERE verses_fts MATCH ? AND v.translation_id = ?
       ORDER BY rank LIMIT ?`
    )
    .all(match, translationId, Math.min(500, limit)) as SearchHit[]
  return hits
}

export function getBiblePrefs(db: BibleDb): BiblePrefs {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'prefs'").get() as { value: string } | undefined
  let prefs: BiblePrefs = defaultBiblePrefs
  try {
    if (row) prefs = { ...defaultBiblePrefs, ...(JSON.parse(row.value) as Partial<BiblePrefs>) }
  } catch {
    // Damaged setting: start from the defaults.
  }
  const known = new Set((db.prepare('SELECT id FROM translations').all() as { id: string }[]).map((r) => r.id))
  return { ...prefs, selected: prefs.selected.filter((id) => known.has(id)).slice(0, MAX_PARALLEL) }
}

export function setBiblePrefs(db: BibleDb, prefs: BiblePrefs): BiblePrefs {
  const clean: BiblePrefs = {
    selected: [...new Set(prefs.selected.map(String))].slice(0, MAX_PARALLEL),
    layout: prefs.layout === 'stacked' ? 'stacked' : 'columns',
    versesPerSlide: Math.max(0, Math.min(6, Math.floor(Number(prefs.versesPerSlide) || 0)))
  }
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('prefs', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(JSON.stringify(clean))
  return getBiblePrefs(db)
}
