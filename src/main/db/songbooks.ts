import { createHash, randomUUID } from 'node:crypto'
import { parsedToSong, parseSongFile } from '@shared/formats'
import {
  cleanNumber,
  parseReviewNotes,
  songbookInfo,
  songbookOrder,
  type SongbookImportResult
} from '@shared/songbooks'
import { getSong, saveSongs, type Db } from './database'

/** One file from a songbook folder or zip: ChordPro songs and the review-*.txt notes. */
export interface SongbookFile {
  name: string
  text: string
}

export const SONGBOOK_SONG_EXTENSIONS = ['cho', 'chordpro', 'chopro', 'crd', 'pro']

/**
 * The same id on every computer for the same thing, e.g. "song:DN5:113".
 * Two churches or two laptops that import the same book get the same song ids,
 * so syncing with a server later can match them up.
 */
export function stableId(key: string): string {
  const h = createHash('sha1').update(`vespers:${key}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

export function isSongbookSongFile(name: string): boolean {
  const ext = /\.([^.\\/]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''
  return SONGBOOK_SONG_EXTENSIONS.includes(ext)
}

export function isReviewFile(name: string): boolean {
  return /(^|[\\/])review[^\\/]*\.txt$/i.test(name)
}

function ensureSongbook(db: Db, code: string): { id: string; name: string } {
  const info = songbookInfo(code)
  const row = db.prepare('SELECT id, name FROM songbooks WHERE code = ?').get(info.code) as { id: string; name: string } | undefined
  if (row) return row
  const id = stableId(`songbook:${info.code}`)
  db.prepare('INSERT INTO songbooks (id, code, name, series, edition) VALUES (?, ?, ?, ?, ?)').run(
    id,
    info.code,
    info.name,
    info.series,
    info.edition
  )
  return { id, name: info.name }
}

/** A folder named after the book, under the top Songs folder, so the book can be browsed. */
function ensureBookFolder(db: Db, name: string): string | null {
  const root = db.prepare('SELECT id FROM folders WHERE parent_id IS NULL ORDER BY sort_order LIMIT 1').get() as { id: string } | undefined
  if (!root) return null
  const existing = db.prepare('SELECT id FROM folders WHERE parent_id = ? AND name = ?').get(root.id, name) as { id: string } | undefined
  if (existing) return existing.id
  const { next } = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM folders WHERE parent_id = ?').get(root.id) as {
    next: number
  }
  const id = randomUUID()
  db.prepare('INSERT INTO folders (id, parent_id, name, kind, sort_order) VALUES (?, ?, ?, ?, ?)').run(id, root.id, name, 'songs', next)
  return id
}

/**
 * Add the songs of one or more printed songbooks to the library. Each file says
 * which book and number it is ({meta: songbook DN5}, {meta: number 113}).
 * A number already in the library is left as it is, unless replace is set:
 * then its words and chords are replaced, and its folder and look are kept.
 */
export function importSongbookFiles(db: Db, files: SongbookFile[], options: { replace: boolean }): SongbookImportResult {
  const notes = new Map<string, string[]>()
  for (const file of files.filter((f) => isReviewFile(f.name))) {
    for (const [key, list] of parseReviewNotes(file.text)) notes.set(key, [...(notes.get(key) ?? []), ...list])
  }

  const result: SongbookImportResult = { books: [], flagged: [], errors: [] }
  const bookStats = new Map<string, SongbookImportResult['books'][number]>()
  const seen = new Set<string>()

  db.transaction(() => {
    for (const file of files.filter((f) => isSongbookSongFile(f.name))) {
      const shortName = file.name.split(/[\\/]/).pop() ?? file.name
      let parsed
      try {
        parsed = parseSongFile(shortName, file.text)
      } catch (err) {
        result.errors.push(`${shortName}: ${err instanceof Error ? err.message : String(err)}`)
        continue
      }
      if (!parsed.songbook) {
        result.errors.push(`${shortName}: no songbook and number in the file ({meta: songbook …} and {meta: number …})`)
        continue
      }
      if (parsed.sections.length === 0) {
        result.errors.push(`${shortName}: no lyrics found`)
        continue
      }
      songbookOrder(parsed)
      const info = songbookInfo(parsed.songbook.code)
      const number = cleanNumber(parsed.songbook.number)
      const key = `${info.code} ${number}`
      if (seen.has(key)) {
        result.errors.push(`${shortName}: ${key} appears twice; only the first was used`)
        continue
      }
      seen.add(key)

      const book = ensureSongbook(db, info.code)
      let stats = bookStats.get(info.code)
      if (!stats) {
        stats = { code: info.code, name: book.name, added: 0, updated: 0, unchanged: 0 }
        bookStats.set(info.code, stats)
      }
      const note = (notes.get(key) ?? []).join('\n')
      const entry = db
        .prepare('SELECT song_id AS songId FROM songbook_entries WHERE songbook_id = ? AND number = ?')
        .get(book.id, number) as { songId: string } | undefined

      let songId: string
      if (entry) {
        songId = entry.songId
        if (options.replace) {
          const current = getSong(db, songId)!
          const song = parsedToSong(parsed, current.folderId, randomUUID)
          saveSongs(db, [{ ...song, id: songId, style: current.style, tags: current.tags }])
          stats.updated++
        } else stats.unchanged++
        db.prepare("UPDATE songbook_entries SET review_note = ?, updated_at = datetime('now') WHERE songbook_id = ? AND number = ?").run(
          note,
          book.id,
          number
        )
      } else {
        const song = parsedToSong(parsed, ensureBookFolder(db, book.name), randomUUID)
        songId = stableId(`song:${info.code}:${number}`)
        // A song with this id can exist if it was moved out of the book by hand; give this one its own id.
        if (db.prepare('SELECT 1 FROM songs WHERE id = ?').get(songId)) songId = randomUUID()
        saveSongs(db, [{ ...song, id: songId }])
        db.prepare('INSERT INTO songbook_entries (songbook_id, number, song_id, review_note) VALUES (?, ?, ?, ?)').run(
          book.id,
          number,
          songId,
          note
        )
        stats.added++
      }
      if (note) result.flagged.push({ songId, ref: key, title: parsed.title, notes: note.split('\n') })
    }
  })()

  result.books = [...bookStats.values()]
  result.flagged.sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }))
  if (result.books.length === 0 && result.errors.length === 0) result.errors.push('No ChordPro song files (.cho) were found.')
  return result
}
