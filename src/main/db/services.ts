import { randomUUID } from 'node:crypto'
import {
  buildServiceFile,
  cleanService,
  parseServiceFile,
  type Service,
  type ServiceItem,
  type ServiceSummary
} from '@shared/service'
import type { Song } from '@shared/types'
import { getSong, saveSongs, type Db } from './database'

interface Row {
  id: string
  name: string
  date: string
  items: string
  updatedAt: string
}

function parseItems(json: string): ServiceItem[] {
  try {
    return cleanService({ name: 'x', items: JSON.parse(json) }).items
  } catch {
    return []
  }
}

/** Every saved service, the most recently changed first. */
export function listServices(db: Db): ServiceSummary[] {
  const rows = db
    .prepare(
      `SELECT id, name, service_date AS date, json_array_length(items) AS itemCount, updated_at AS updatedAt
       FROM services ORDER BY updated_at DESC, rowid DESC`
    )
    .all() as ServiceSummary[]
  return rows
}

export function getService(db: Db, id: string): Service | null {
  const row = db
    .prepare('SELECT id, name, service_date AS date, items, updated_at AS updatedAt FROM services WHERE id = ?')
    .get(id) as Row | undefined
  if (!row) return null
  return { id: row.id, name: row.name, date: row.date, items: parseItems(row.items), updatedAt: row.updatedAt }
}

/** Create or replace a service; returns it as stored. */
export function saveService(db: Db, input: Partial<Service>): Service {
  const id = typeof input.id === 'string' && input.id ? input.id.slice(0, 64) : randomUUID()
  const clean = cleanService(input)
  db.prepare(
    `INSERT INTO services (id, name, service_date, items) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name, service_date = excluded.service_date, items = excluded.items,
       updated_at = strftime('%Y-%m-%d %H:%M:%f', 'now')`
  ).run(id, clean.name, clean.date, JSON.stringify(clean.items))
  return getService(db, id)!
}

export function deleteService(db: Db, id: string): void {
  db.prepare('DELETE FROM services WHERE id = ?').run(id)
}

/** The text of a .vservice file: the service and every song it uses. Null if the service is gone. */
export function exportServiceFile(db: Db, id: string): { name: string; text: string } | null {
  const service = getService(db, id)
  if (!service) return null
  const songIds = [...new Set(service.items.flatMap((i) => (i.kind === 'song' ? [i.songId] : [])))]
  const songs = songIds.map((songId) => getSong(db, songId)).filter((s): s is Song => !!s)
  return { name: service.name, text: JSON.stringify(buildServiceFile(service, songs), null, 1) }
}

/**
 * Opens a .vservice file as a new service. Songs the library does not have yet
 * are added to the top folder; songs it already has are left as they are.
 */
export function importServiceFile(
  db: Db,
  text: string
): { ok: true; service: Service; addedSongs: number } | { ok: false; error: string } {
  const parsed = parseServiceFile(text)
  if (!parsed.ok) return parsed
  const missing = (parsed.songs as Partial<Song>[]).filter(
    (s) =>
      typeof s.id === 'string' &&
      s.id &&
      parsed.service.items.some((i) => i.kind === 'song' && i.songId === s.id) &&
      !getSong(db, s.id)
  )
  return db.transaction(() => {
    saveSongs(
      db,
      missing.map((s) => ({ ...(s as Song), folderId: null }))
    )
    const service = saveService(db, { ...parsed.service, id: randomUUID() })
    return { ok: true as const, service, addedSongs: missing.length }
  })()
}
