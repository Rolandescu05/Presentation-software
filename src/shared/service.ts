import type { SectionType, Slide, Song } from './types'

/**
 * A service (order of worship): the songs, readings, slides and headings for
 * one meeting, in the order they happen. Saved in the library database and
 * as a .vservice file to carry to another computer.
 */

interface ItemBase {
  id: string
  title: string
  /** A private note for the operator, e.g. "Pastor prays after verse 2". */
  note: string
}

/** A song from the library. The slides are built from the library at show time, so edits carry over. */
export interface SongItem extends ItemBase {
  kind: 'song'
  songId: string
  /** null means the song's default arrangement. */
  arrangementId: string | null
}

/** A Bible passage. The slides are kept as they were added, in every translation shown. */
export interface ScriptureItem extends ItemBase {
  kind: 'scripture'
  slides: Slide[]
}

/** Typed slides, e.g. announcements. A blank line starts a new slide. */
export interface TextItem extends ItemBase {
  kind: 'text'
  text: string
}

/** Custom slides from the Slides library. Built from the library at show time, so edits carry over. */
export interface DeckItem extends ItemBase {
  kind: 'deck'
  deckId: string
}

/** An audio track (a backing track) from the Slides library. It plays in the control window. */
export interface AudioItem extends ItemBase {
  kind: 'audio'
  trackId: string
}

/** A heading that groups the order, e.g. "Sermon" or "Communion". It has no slides. */
export interface HeadingItem extends ItemBase {
  kind: 'heading'
}

export type ServiceItem = SongItem | ScriptureItem | TextItem | DeckItem | AudioItem | HeadingItem
export type ServiceItemKind = ServiceItem['kind']

export interface Service {
  id: string
  name: string
  /** YYYY-MM-DD, or empty. */
  date: string
  items: ServiceItem[]
  updatedAt: string
}

export interface ServiceSummary {
  id: string
  name: string
  date: string
  itemCount: number
  updatedAt: string
}

export const SERVICE_FILE_FORMAT = 'vespers-service'
export const SERVICE_FILE_EXTENSION = 'vservice'

/** What a .vservice file holds: the service and every song it uses, so it opens on any computer. */
export interface ServiceFile {
  format: typeof SERVICE_FILE_FORMAT
  version: 1
  service: { name: string; date: string; items: ServiceItem[] }
  songs: Song[]
}

export const MAX_SERVICE_ITEMS = 500

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const SECTION_TYPES = new Set<string>([
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'tag',
  'interlude',
  'instrumental',
  'outro',
  'ending'
])

/** Keeps only the parts of a stored slide the renderer draws as text. Styles are dropped: scripture uses the theme. */
function cleanSlide(input: unknown, i: number): Slide | null {
  if (!isObject(input)) return null
  const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 40).map((l) => str(l, 2000))
  const slide: Slide = {
    id: str(input.id, 200) || `slide:${i}`,
    sectionType: SECTION_TYPES.has(str(input.sectionType, 20)) ? (input.sectionType as SectionType) : null,
    label: str(input.label, 120),
    lines,
    footer: str(input.footer, 500)
  }
  const s = input.scripture
  if (isObject(s) && Array.isArray(s.columns)) {
    slide.scripture = {
      layout: s.layout === 'stacked' ? 'stacked' : 'columns',
      columns: s.columns
        .slice(0, 4)
        .filter(isObject)
        .map((c) => ({
          abbrev: str(c.abbrev, 20),
          language: str(c.language, 10),
          reference: str(c.reference, 200),
          verses: (Array.isArray(c.verses) ? c.verses : [])
            .slice(0, 200)
            .filter(isObject)
            .map((v) => {
              const verse = { chapter: num(v.chapter), verse: num(v.verse), text: str(v.text, 5000) }
              const part = isObject(v.part) ? { index: num(v.part.index), count: num(v.part.count) } : null
              // A split verse keeps its part, so the number shows on its first slide only.
              return part && part.count > 1 && part.index >= 0 && part.index < part.count ? { ...verse, part } : verse
            })
        }))
    }
  }
  return slide
}

function newId(): string {
  return globalThis.crypto.randomUUID()
}

/** Checks one item that came from a file or over IPC. Unknown kinds are dropped. */
export function cleanItem(input: unknown): ServiceItem | null {
  if (!isObject(input)) return null
  const base = { id: str(input.id, 64) || newId(), title: str(input.title, 300).trim(), note: str(input.note, 1000) }
  switch (input.kind) {
    case 'song': {
      const songId = str(input.songId, 64)
      if (!songId) return null
      return {
        ...base,
        kind: 'song',
        songId,
        arrangementId: input.arrangementId ? str(input.arrangementId, 64) : null,
        title: base.title || 'Song'
      }
    }
    case 'scripture': {
      const slides = (Array.isArray(input.slides) ? input.slides : [])
        .slice(0, 300)
        .map(cleanSlide)
        .filter((s): s is Slide => !!s)
      if (slides.length === 0) return null
      return { ...base, kind: 'scripture', slides, title: base.title || 'Scripture' }
    }
    case 'text':
      return { ...base, kind: 'text', text: str(input.text, 20000).replace(/\r\n?/g, '\n'), title: base.title || 'Slides' }
    case 'deck': {
      const deckId = str(input.deckId, 64)
      return deckId ? { ...base, kind: 'deck', deckId, title: base.title || 'Slides' } : null
    }
    case 'audio': {
      const trackId = str(input.trackId, 64)
      return trackId ? { ...base, kind: 'audio', trackId, title: base.title || 'Audio' } : null
    }
    case 'heading':
      return { ...base, kind: 'heading', title: base.title || 'Heading' }
    default:
      return null
  }
}

/** Checks a whole service. Duplicate item ids get new ones so drag and drop stays unambiguous. */
export function cleanService(input: unknown): { name: string; date: string; items: ServiceItem[] } {
  const s = isObject(input) ? input : {}
  const seen = new Set<string>()
  const items = (Array.isArray(s.items) ? s.items : [])
    .slice(0, MAX_SERVICE_ITEMS)
    .map(cleanItem)
    .filter((i): i is ServiceItem => !!i)
    .map((item) => {
      if (seen.has(item.id)) item = { ...item, id: newId() }
      seen.add(item.id)
      return item
    })
  const date = str(s.date, 10)
  return {
    name: str(s.name, 200).trim() || 'Service',
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    items
  }
}

export function buildServiceFile(service: Service, songs: Song[]): ServiceFile {
  return {
    format: SERVICE_FILE_FORMAT,
    version: 1,
    service: { name: service.name, date: service.date, items: service.items },
    songs
  }
}

export type ParsedServiceFile =
  | { ok: true; service: { name: string; date: string; items: ServiceItem[] }; songs: unknown[] }
  | { ok: false; error: string }

/** Reads a .vservice file. Songs are returned raw; the database checks them when it saves them. */
export function parseServiceFile(text: string): ParsedServiceFile {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    return { ok: false, error: 'This file is not a Vespers service.' }
  }
  if (!isObject(data) || data.format !== SERVICE_FILE_FORMAT) return { ok: false, error: 'This file is not a Vespers service.' }
  if (typeof data.version !== 'number' || data.version > 1) {
    return { ok: false, error: 'This service was saved by a newer version of Vespers. Update the app to open it.' }
  }
  const service = cleanService(data.service)
  const songs = (Array.isArray(data.songs) ? data.songs : []).filter(isObject)
  return { ok: true, service, songs }
}

/** Moves the item at `from` so it lands before the item now at `to` (to may equal length, the end). */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length) return items
  const target = Math.max(0, Math.min(items.length, to))
  if (target === from || target === from + 1) return items
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(target > from ? target - 1 : target, 0, item)
  return next
}

/** Inserts items before `index` (or at the end when index is null or past it). */
export function insertItems<T>(items: T[], index: number | null, add: T[]): T[] {
  const at = index === null ? items.length : Math.max(0, Math.min(items.length, index))
  return [...items.slice(0, at), ...add, ...items.slice(at)]
}

/** The next item after `index` that has slides, in the given direction. Headings and audio have none. */
export function neighbourWithSlides(items: ServiceItem[], index: number, delta: 1 | -1): number | null {
  for (let i = index + delta; i >= 0 && i < items.length; i += delta) if (items[i].kind !== 'heading' && items[i].kind !== 'audio') return i
  return null
}

/** The date of the coming Sunday (today, if it is Sunday) as YYYY-MM-DD in local time. */
export function nextSunday(from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + ((7 - from.getDay()) % 7))
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Sun 30 Nov 2026". */
export function formatServiceDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return ''
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}
