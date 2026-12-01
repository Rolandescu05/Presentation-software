import { randomUUID } from 'node:crypto'
import {
  cleanDeck,
  deckFiles,
  type AudioTrack,
  type Deck,
  type DeckSlide,
  type SlideFolder,
  type SlideLibrary,
  type SlideLibraryItem
} from '@shared/deck'
import { isMediaFile } from '@shared/look'
import type { Db } from '../db/database'

/**
 * The Slides library lives in library.sqlite next to the songs: folders the
 * operator makes, decks of custom slides and audio tracks. Nothing is created
 * here on first run; the library starts empty.
 */

interface ItemRow {
  id: string
  folderId: string | null
  kind: 'deck' | 'audio'
  name: string
  data: string
  updatedAt: string
}

const ITEM_COLUMNS = 'id, folder_id AS folderId, kind, name, data, updated_at AS updatedAt'

function parse(data: string): Record<string, unknown> {
  try {
    const value = JSON.parse(data) as unknown
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function folderExists(db: Db, id: string | null): boolean {
  return id === null || !!db.prepare('SELECT 1 FROM slide_folders WHERE id = ?').get(id)
}

export function getSlideLibrary(db: Db): SlideLibrary {
  const folders = db
    .prepare('SELECT id, parent_id AS parentId, name FROM slide_folders')
    .all() as SlideFolder[]
  // A to Z, with accented letters in their place: "Ének" next to "Esti".
  folders.sort((a, b) => a.name.localeCompare(b.name, 'hu', { sensitivity: 'base', numeric: true }))
  const rows = db.prepare(`SELECT ${ITEM_COLUMNS} FROM slide_items`).all() as ItemRow[]
  rows.sort((a, b) => a.name.localeCompare(b.name, 'hu', { sensitivity: 'base', numeric: true }))
  const items = rows.map((row): SlideLibraryItem => {
    const data = parse(row.data)
    if (row.kind === 'audio') {
      return { id: row.id, folderId: row.folderId, kind: 'audio', name: row.name, slideCount: 0, duration: Number(data.duration) || 0, cover: null, updatedAt: row.updatedAt }
    }
    const slides = Array.isArray(data.slides) ? data.slides : []
    const deck = cleanDeck({ slides: slides.slice(0, 1) })
    return {
      id: row.id,
      folderId: row.folderId,
      kind: 'deck',
      name: row.name,
      slideCount: slides.length,
      duration: 0,
      cover: (deck.slides[0] as DeckSlide | undefined) ?? null,
      updatedAt: row.updatedAt
    }
  })
  return { folders, items }
}

export function getDeck(db: Db, id: string): Deck | null {
  const row = db.prepare(`SELECT ${ITEM_COLUMNS} FROM slide_items WHERE id = ? AND kind = 'deck'`).get(id) as ItemRow | undefined
  if (!row) return null
  const data = parse(row.data)
  return cleanDeck({ ...data, id: row.id, folderId: row.folderId, name: row.name, updatedAt: row.updatedAt })
}

/** Create or update a deck; returns it as saved. */
export function saveDeck(db: Db, input: Deck): Deck {
  const deck = cleanDeck(input)
  if (!folderExists(db, deck.folderId)) deck.folderId = null
  const data = JSON.stringify({ source: deck.source, slides: deck.slides })
  db.prepare(
    `INSERT INTO slide_items (id, folder_id, kind, name, data) VALUES (?, ?, 'deck', ?, ?)
     ON CONFLICT(id) DO UPDATE SET folder_id = excluded.folder_id, name = excluded.name, data = excluded.data, updated_at = datetime('now')`
  ).run(deck.id, deck.folderId, deck.name, data)
  return getDeck(db, deck.id)!
}

export function getAudio(db: Db, id: string): AudioTrack | null {
  const row = db.prepare(`SELECT ${ITEM_COLUMNS} FROM slide_items WHERE id = ? AND kind = 'audio'`).get(id) as ItemRow | undefined
  if (!row) return null
  const data = parse(row.data)
  if (!isMediaFile(data.file)) return null
  return { id: row.id, folderId: row.folderId, name: row.name, file: data.file, duration: Number(data.duration) || 0, updatedAt: row.updatedAt }
}

export function addAudio(db: Db, name: string, file: string, folderId: string | null): AudioTrack {
  const id = randomUUID()
  db.prepare(`INSERT INTO slide_items (id, folder_id, kind, name, data) VALUES (?, ?, 'audio', ?, ?)`).run(
    id,
    folderExists(db, folderId) ? folderId : null,
    name.trim().slice(0, 200) || 'Audio',
    JSON.stringify({ file, duration: 0 })
  )
  return getAudio(db, id)!
}

/** The player measures a track the first time it loads it. */
export function setAudioDuration(db: Db, id: string, seconds: number): void {
  const track = getAudio(db, id)
  if (!track || !Number.isFinite(seconds) || seconds <= 0) return
  db.prepare("UPDATE slide_items SET data = ? WHERE id = ? AND kind = 'audio'").run(
    JSON.stringify({ file: track.file, duration: Math.round(seconds * 10) / 10 }),
    id
  )
}

export function createSlideFolder(db: Db, name: string, parentId: string | null): SlideFolder {
  const parent = parentId && folderExists(db, parentId) ? parentId : null
  const { next } = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM slide_folders WHERE parent_id IS ?')
    .get(parent) as { next: number }
  const folder: SlideFolder = { id: randomUUID(), parentId: parent, name: name.trim().slice(0, 120) || 'New folder' }
  db.prepare('INSERT INTO slide_folders (id, parent_id, name, sort_order) VALUES (?, ?, ?, ?)').run(folder.id, folder.parentId, folder.name, next)
  return folder
}

export function renameSlideFolder(db: Db, id: string, name: string): void {
  const clean = name.trim().slice(0, 120)
  if (clean) db.prepare('UPDATE slide_folders SET name = ? WHERE id = ?').run(clean, id)
}

/** Delete a folder. What was inside it moves up to its parent, so nothing is lost. */
export function deleteSlideFolder(db: Db, id: string): void {
  db.transaction(() => {
    const row = db.prepare('SELECT parent_id AS parentId FROM slide_folders WHERE id = ?').get(id) as { parentId: string | null } | undefined
    if (!row) return
    db.prepare('UPDATE slide_items SET folder_id = ? WHERE folder_id = ?').run(row.parentId, id)
    db.prepare('UPDATE slide_folders SET parent_id = ? WHERE parent_id = ?').run(row.parentId, id)
    db.prepare('DELETE FROM slide_folders WHERE id = ?').run(id)
  })()
}

/** Move a folder into another one (or to the top with null). A folder cannot go inside itself. */
export function moveSlideFolder(db: Db, id: string, parentId: string | null): void {
  if (parentId !== null) {
    if (!folderExists(db, parentId)) return
    // Walk up from the target: if we meet the folder being moved, it would land inside itself.
    let current: string | null = parentId
    const seen = new Set<string>()
    while (current && !seen.has(current)) {
      if (current === id) return
      seen.add(current)
      current = (db.prepare('SELECT parent_id AS p FROM slide_folders WHERE id = ?').get(current) as { p: string | null } | undefined)?.p ?? null
    }
  }
  db.prepare('UPDATE slide_folders SET parent_id = ? WHERE id = ?').run(parentId, id)
}

export function moveSlideItem(db: Db, id: string, folderId: string | null): void {
  if (!folderExists(db, folderId)) return
  db.prepare("UPDATE slide_items SET folder_id = ?, updated_at = datetime('now') WHERE id = ?").run(folderId, id)
}

export function renameSlideItem(db: Db, id: string, name: string): void {
  const clean = name.trim().slice(0, 200)
  if (clean) db.prepare("UPDATE slide_items SET name = ?, updated_at = datetime('now') WHERE id = ?").run(clean, id)
}

export function duplicateDeck(db: Db, id: string): Deck | null {
  const deck = getDeck(db, id)
  if (!deck) return null
  return saveDeck(db, { ...deck, id: randomUUID(), name: `${deck.name} (copy)` })
}

/** Remove a deck or track. Returns the media files it used, so the caller can delete the ones nothing else needs. */
export function deleteSlideItem(db: Db, id: string): string[] {
  const deck = getDeck(db, id)
  const audio = deck ? null : getAudio(db, id)
  db.prepare('DELETE FROM slide_items WHERE id = ?').run(id)
  if (deck) return deckFiles(deck)
  return audio ? [audio.file] : []
}

/** True when a deck or track still uses the file. */
export function slidesUseFile(db: Db, file: string): boolean {
  const pattern = `%${file.replace(/[\\%_]/g, '\\$&')}%`
  return !!db.prepare("SELECT 1 FROM slide_items WHERE data LIKE ? ESCAPE '\\' LIMIT 1").get(pattern)
}
