import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import { SECTION_STYLES } from '@shared/sections'
import { cleanBackground } from '@shared/look'
import { searchKey } from '@shared/search'
import type { SongbookRef } from '@shared/songbooks'
import {
  defaultSongStyle,
  type Arrangement,
  type Folder,
  type Library,
  type LibrarySong,
  type SectionType,
  type Song,
  type SongSection,
  type SongStyle,
  type SongTheme
} from '@shared/types'
import { migrations } from './migrations'
import { seedFolders, seedSongs } from './seed'

export type Db = Database.Database

export function openDatabase(file: string): Db {
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  seedIfEmpty(db)
  return db
}

export function migrate(db: Db): void {
  const current = db.pragma('user_version', { simple: true }) as number
  for (let version = current; version < migrations.length; version++) {
    db.transaction(() => {
      db.exec(migrations[version])
      db.pragma(`user_version = ${version + 1}`)
    })()
  }
}

function seedIfEmpty(db: Db): void {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM folders').get() as { count: number }
  if (count > 0) return

  db.transaction(() => {
    const rootId = randomUUID()
    const insertFolder = db.prepare(
      'INSERT INTO folders (id, parent_id, name, kind, sort_order) VALUES (?, ?, ?, ?, ?)'
    )
    insertFolder.run(rootId, null, 'Songs', 'songs', 0)
    const folderIds = new Map<string, string>()
    seedFolders.forEach((name, i) => {
      const id = randomUUID()
      folderIds.set(name, id)
      insertFolder.run(id, rootId, name, 'songs', i)
    })

    const insertSong = db.prepare(
      `INSERT INTO songs (id, folder_id, title, authors, copyright, default_key, language)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    const insertSection = db.prepare(
      `INSERT INTO song_sections (id, song_id, type, number, body, sort_order) VALUES (?, ?, ?, ?, ?, ?)`
    )
    const insertArrangement = db.prepare(
      `INSERT INTO arrangements (id, song_id, name, section_order, is_default) VALUES (?, ?, ?, ?, 1)`
    )
    for (const song of seedSongs) {
      const songId = randomUUID()
      insertSong.run(
        songId,
        folderIds.get(song.folder) ?? null,
        song.title,
        song.authors,
        song.copyright,
        song.defaultKey,
        song.language
      )
      const sectionIds = song.sections.map((section, i) => {
        const id = randomUUID()
        insertSection.run(id, songId, section.type, section.number, section.body, i)
        return id
      })
      const order = song.arrangement.map((i) => sectionIds[i])
      insertArrangement.run(randomUUID(), songId, 'Default', JSON.stringify(order))
    }
  })()
}

const DAY = 24 * 60 * 60 * 1000

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

export function getLibrary(db: Db): Library {
  const folders = db
    .prepare('SELECT id, parent_id AS parentId, name, sort_order AS sortOrder FROM folders ORDER BY sort_order, name')
    .all() as Folder[]
  const rows = db
    .prepare(
      `SELECT s.id, s.folder_id AS folderId, s.title, s.authors, s.language, s.ccli_number AS ccliNumber,
              (SELECT group_concat(body, char(10)) FROM song_sections WHERE song_id = s.id) AS lyrics,
              (SELECT MAX(used_at) FROM song_usage WHERE song_id = s.id) AS lastUsed,
              (SELECT COUNT(*) FROM song_usage WHERE song_id = s.id AND used_at >= ?) AS usesThisYear
       FROM songs s`
    )
    .all(new Date(Date.now() - 365 * DAY).toISOString()) as (Omit<LibrarySong, 'titleKey' | 'infoKey' | 'lyricsKey' | 'refs' | 'reviewNote'> & {
    lyrics: string | null
  })[]
  const books = songbookRefs(db)
  const songs = rows
    .map(({ lyrics, ...song }): LibrarySong => ({
      ...song,
      refs: books.get(song.id)?.refs ?? [],
      reviewNote: books.get(song.id)?.note ?? '',
      titleKey: searchKey(song.title),
      infoKey: searchKey(`${song.authors} ${song.ccliNumber}`),
      lyricsKey: searchKey(lyrics ?? '')
    }))
    .sort((a, b) => collator.compare(a.title, b.title))
  return { folders, songs }
}

/** Every song's places in the printed songbooks, for the library list and search. */
function songbookRefs(db: Db): Map<string, { refs: SongbookRef[]; note: string }> {
  const rows = db
    .prepare(
      `SELECT e.song_id AS songId, b.code, e.number, e.review_note AS note
       FROM songbook_entries e JOIN songbooks b ON b.id = e.songbook_id
       ORDER BY b.series, b.edition, b.code`
    )
    .all() as { songId: string; code: string; number: string; note: string }[]
  const out = new Map<string, { refs: SongbookRef[]; note: string }>()
  for (const r of rows) {
    const item = out.get(r.songId) ?? { refs: [], note: '' }
    item.refs.push({ code: r.code, number: r.number })
    if (r.note) item.note = item.note ? `${item.note}\n${r.note}` : r.note
    out.set(r.songId, item)
  }
  return out
}

interface SongRow {
  id: string
  folderId: string | null
  title: string
  authors: string
  copyright: string
  ccliNumber: string
  defaultKey: string
  language: string
  tempo: number | null
  tags: string
  style: string
}

function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

export function getSong(db: Db, id: string): Song | null {
  const row = db
    .prepare(
      `SELECT id, folder_id AS folderId, title, authors, copyright, ccli_number AS ccliNumber,
              default_key AS defaultKey, language, tempo, tags, style
       FROM songs WHERE id = ?`
    )
    .get(id) as SongRow | undefined
  if (!row) return null
  const sections = db
    .prepare('SELECT id, type, number, label, body FROM song_sections WHERE song_id = ? ORDER BY sort_order')
    .all(id) as SongSection[]
  const arrangements = (
    db
      .prepare(
        'SELECT id, name, section_order AS sectionOrder FROM arrangements WHERE song_id = ? ORDER BY is_default DESC, sort_order'
      )
      .all(id) as { id: string; name: string; sectionOrder: string }[]
  ).map((a): Arrangement => ({ id: a.id, name: a.name, order: parseJson<string[]>(a.sectionOrder, []) }))
  return {
    ...row,
    tags: parseJson<string[]>(row.tags, []),
    style: cleanStyle(parseJson<Partial<SongStyle>>(row.style, {})),
    sections,
    arrangement: arrangements[0]?.order ?? [],
    arrangements
  }
}

const SECTION_TYPES = new Set<string>(Object.keys(SECTION_STYLES))
const str = (v: unknown, max = 20000): string => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max)

const colour = (v: unknown): string | null => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null)
const between = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null

/** Only well-formed values reach the slide CSS. */
export function cleanStyle(input: Partial<SongStyle> | undefined): SongStyle {
  const s = input ?? {}
  const background = cleanBackground(s.background)
  return {
    ...defaultSongStyle,
    fontSize: between(s.fontSize, 24, 200),
    linesPerSlide: between(s.linesPerSlide, 1, 12),
    textColour: colour(s.textColour),
    uppercase: s.uppercase === true,
    background
  }
}

/** Check and tidy a song that came over IPC before writing it. */
function cleanSong(input: Song): Song {
  const sections = (Array.isArray(input.sections) ? input.sections : []).map((s) => ({
    id: str(s.id, 64) || randomUUID(),
    type: (SECTION_TYPES.has(s.type) ? s.type : 'verse') as SectionType,
    number: typeof s.number === 'number' && Number.isFinite(s.number) ? Math.round(s.number) : null,
    label: str(s.label, 80),
    body: str(s.body).replace(/\r\n?/g, '\n')
  }))
  const ids = new Set(sections.map((s) => s.id))
  const arrangements = (Array.isArray(input.arrangements) ? input.arrangements : []).map((a) => ({
    id: str(a.id, 64) || randomUUID(),
    name: str(a.name, 80) || 'Arrangement',
    order: (Array.isArray(a.order) ? a.order : []).map((id) => str(id, 64)).filter((id) => ids.has(id))
  }))
  const style = cleanStyle(input.style)
  return {
    id: str(input.id, 64) || randomUUID(),
    folderId: input.folderId ? str(input.folderId, 64) : null,
    title: str(input.title, 300).trim() || 'Untitled song',
    authors: str(input.authors, 500).trim(),
    copyright: str(input.copyright, 500).trim(),
    ccliNumber: str(input.ccliNumber, 20).trim(),
    defaultKey: str(input.defaultKey, 10).trim(),
    language: str(input.language, 10).trim(),
    tempo: typeof input.tempo === 'number' && input.tempo > 0 ? Math.round(input.tempo) : null,
    tags: (Array.isArray(input.tags) ? input.tags : []).map((t) => str(t, 60).trim()).filter(Boolean),
    style,
    sections,
    arrangement: arrangements[0]?.order ?? [],
    arrangements
  }
}

function rootFolderId(db: Db): string | null {
  const row = db.prepare('SELECT id FROM folders WHERE parent_id IS NULL ORDER BY sort_order LIMIT 1').get() as
    | { id: string }
    | undefined
  return row?.id ?? null
}

function writeSong(db: Db, input: Song): string {
  const song = cleanSong(input)
  const folderExists =
    song.folderId && db.prepare('SELECT 1 FROM folders WHERE id = ?').get(song.folderId) !== undefined
  const folderId = folderExists ? song.folderId : rootFolderId(db)
  db.prepare(
    `INSERT INTO songs (id, folder_id, title, authors, copyright, ccli_number, default_key, tempo, language, tags, style)
     VALUES (@id, @folderId, @title, @authors, @copyright, @ccliNumber, @defaultKey, @tempo, @language, @tags, @style)
     ON CONFLICT(id) DO UPDATE SET
       folder_id = excluded.folder_id, title = excluded.title, authors = excluded.authors,
       copyright = excluded.copyright, ccli_number = excluded.ccli_number, default_key = excluded.default_key,
       tempo = excluded.tempo, language = excluded.language, tags = excluded.tags, style = excluded.style,
       updated_at = datetime('now')`
  ).run({ ...song, folderId, tags: JSON.stringify(song.tags), style: JSON.stringify(song.style) })
  db.prepare('DELETE FROM song_sections WHERE song_id = ?').run(song.id)
  db.prepare('DELETE FROM arrangements WHERE song_id = ?').run(song.id)
  const insertSection = db.prepare(
    'INSERT INTO song_sections (id, song_id, type, number, label, body, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
  song.sections.forEach((s, i) => insertSection.run(s.id, song.id, s.type, s.number, s.label, s.body, i))
  const insertArrangement = db.prepare(
    'INSERT INTO arrangements (id, song_id, name, section_order, is_default, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  )
  song.arrangements.forEach((a, i) => insertArrangement.run(a.id, song.id, a.name, JSON.stringify(a.order), i === 0 ? 1 : 0, i))
  return song.id
}

/** Create or replace a song with its sections and arrangements. */
export function saveSong(db: Db, song: Song): Song {
  const id = db.transaction(() => writeSong(db, song))()
  return getSong(db, id)!
}

/** Save many songs in one go, e.g. after an import. Returns their ids. */
export function saveSongs(db: Db, songs: Song[]): string[] {
  return db.transaction(() => songs.map((song) => writeSong(db, song)))()
}

export function deleteSong(db: Db, id: string): void {
  db.prepare('DELETE FROM songs WHERE id = ?').run(id)
}

/** A full copy with new ids, named "… (copy)". */
export function duplicateSong(db: Db, id: string): Song | null {
  const song = getSong(db, id)
  if (!song) return null
  const ids = new Map(song.sections.map((s) => [s.id, randomUUID()]))
  return saveSong(db, {
    ...song,
    id: randomUUID(),
    title: `${song.title} (copy)`,
    sections: song.sections.map((s) => ({ ...s, id: ids.get(s.id)! })),
    arrangements: song.arrangements.map((a) => ({ ...a, id: randomUUID(), order: a.order.map((o) => ids.get(o)!) }))
  })
}

export function moveSong(db: Db, id: string, folderId: string): void {
  db.prepare("UPDATE songs SET folder_id = ?, updated_at = datetime('now') WHERE id = ?").run(folderId, id)
}

export function createFolder(db: Db, name: string, parentId: string | null): Folder {
  const parent = parentId ?? rootFolderId(db)
  const { next } = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM folders WHERE parent_id IS ?')
    .get(parent) as { next: number }
  const folder: Folder = { id: randomUUID(), parentId: parent, name: name.trim().slice(0, 120) || 'New folder', sortOrder: next }
  db.prepare('INSERT INTO folders (id, parent_id, name, kind, sort_order) VALUES (?, ?, ?, ?, ?)').run(
    folder.id,
    folder.parentId,
    folder.name,
    'songs',
    folder.sortOrder
  )
  return folder
}

export function renameFolder(db: Db, id: string, name: string): void {
  const clean = name.trim().slice(0, 120)
  if (clean) db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(clean, id)
}

/** Delete a folder. Its songs and subfolders move up to the parent, so nothing is lost. */
export function deleteFolder(db: Db, id: string): void {
  db.transaction(() => {
    const row = db.prepare('SELECT parent_id AS parentId FROM folders WHERE id = ?').get(id) as
      | { parentId: string | null }
      | undefined
    if (!row || row.parentId === null) return
    db.prepare('UPDATE songs SET folder_id = ? WHERE folder_id = ?').run(row.parentId, id)
    db.prepare('UPDATE folders SET parent_id = ? WHERE parent_id = ?').run(row.parentId, id)
    db.prepare('DELETE FROM folders WHERE id = ?').run(id)
  })()
}

export function getSetting<T>(db: Db, key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

export function setSetting(db: Db, key: string, value: unknown): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, JSON.stringify(value))
}

/**
 * Note that a song was shown live. Going back to a song within a few hours
 * (the same service, or a rehearsal just before it) counts as the same use.
 * Returns whether a new use was written.
 */
export function recordSongUse(db: Db, songId: string, serviceId: string | null, now = new Date()): boolean {
  if (!db.prepare('SELECT 1 FROM songs WHERE id = ?').get(songId)) return false
  const since = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString()
  const recent = db.prepare('SELECT id FROM song_usage WHERE song_id = ? AND used_at >= ? LIMIT 1').get(songId, since)
  if (recent) return false
  db.prepare('INSERT INTO song_usage (id, song_id, used_at, service_id) VALUES (?, ?, ?, ?)').run(
    randomUUID(),
    songId,
    now.toISOString(),
    serviceId
  )
  return true
}

/** Every date a song was shown live, the latest first. */
export function getSongUses(db: Db, songId: string, limit = 50): string[] {
  return (
    db.prepare('SELECT used_at AS usedAt FROM song_usage WHERE song_id = ? ORDER BY used_at DESC LIMIT ?').all(songId, limit) as {
      usedAt: string
    }[]
  ).map((r) => r.usedAt)
}

export function listThemes(db: Db): SongTheme[] {
  return (
    db.prepare('SELECT id, name, style FROM themes ORDER BY sort_order, name').all() as { id: string; name: string; style: string }[]
  ).map((t) => ({ id: t.id, name: t.name, style: cleanStyle(parseJson<Partial<SongStyle>>(t.style, {})) }))
}

/** Create or update a theme; returns every theme. */
export function saveTheme(db: Db, input: SongTheme): SongTheme[] {
  const id = str(input?.id, 64) || randomUUID()
  const name = str(input?.name, 80).trim() || 'Theme'
  const style = JSON.stringify(cleanStyle(input?.style))
  const { next } = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM themes').get() as { next: number }
  db.prepare(
    `INSERT INTO themes (id, name, style, sort_order) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, style = excluded.style, updated_at = datetime('now')`
  ).run(id, name, style, next)
  return listThemes(db)
}

export function deleteTheme(db: Db, id: string): SongTheme[] {
  db.prepare('DELETE FROM themes WHERE id = ?').run(id)
  return listThemes(db)
}

/** Give every song in a folder (and its subfolders) the same look. Returns how many changed. */
export function applyStyleToFolder(db: Db, folderId: string, style: SongStyle): number {
  const json = JSON.stringify(cleanStyle(style))
  return db
    .prepare(
      `WITH RECURSIVE tree(id) AS (SELECT ? UNION ALL SELECT f.id FROM folders f JOIN tree ON f.parent_id = tree.id)
       UPDATE songs SET style = ?, updated_at = datetime('now') WHERE folder_id IN (SELECT id FROM tree)`
    )
    .run(folderId, json).changes
}
