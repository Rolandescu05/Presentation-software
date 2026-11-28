import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import type { Folder, Library, SectionType, Song } from '@shared/types'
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

export function getLibrary(db: Db): Library {
  const folders = db
    .prepare('SELECT id, parent_id AS parentId, name, sort_order AS sortOrder FROM folders ORDER BY sort_order, name')
    .all() as Folder[]
  const songs = db
    .prepare('SELECT id, folder_id AS folderId, title, language FROM songs ORDER BY title COLLATE NOCASE')
    .all() as Library['songs']
  return { folders, songs }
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
}

export function getSong(db: Db, id: string): Song | null {
  const row = db
    .prepare(
      `SELECT id, folder_id AS folderId, title, authors, copyright, ccli_number AS ccliNumber,
              default_key AS defaultKey, language
       FROM songs WHERE id = ?`
    )
    .get(id) as SongRow | undefined
  if (!row) return null
  const sections = db
    .prepare('SELECT id, type, number, body FROM song_sections WHERE song_id = ? ORDER BY sort_order')
    .all(id) as { id: string; type: SectionType; number: number | null; body: string }[]
  const arrangement = db
    .prepare('SELECT section_order AS sectionOrder FROM arrangements WHERE song_id = ? ORDER BY is_default DESC LIMIT 1')
    .get(id) as { sectionOrder: string } | undefined
  return { ...row, sections, arrangement: arrangement ? (JSON.parse(arrangement.sectionOrder) as string[]) : [] }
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
