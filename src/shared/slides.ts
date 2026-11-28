import { sectionLabel } from './sections'
import type { Slide, Song, SongSection } from './types'

export interface SlideOptions {
  /** Split a section into slides of at most this many lines. Blank lines always split. */
  maxLines: number
}

const defaults: SlideOptions = { maxLines: 4 }

/** Section order to sing in: the arrangement if it has one, otherwise as written. */
export function orderedSections(song: Song): SongSection[] {
  const byId = new Map(song.sections.map((s) => [s.id, s]))
  const ordered = song.arrangement.map((id) => byId.get(id)).filter((s): s is SongSection => !!s)
  return ordered.length > 0 ? ordered : song.sections
}

/** Split one section body into slide-sized groups of lines. */
export function splitSection(body: string, maxLines: number): string[][] {
  const groups: string[][] = []
  const paragraphs = body
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== ''))
    .filter((p) => p.length > 0)
  for (const lines of paragraphs) {
    // Even split: 6 lines with max 4 becomes 3 + 3, not 4 + 2.
    const count = Math.ceil(lines.length / Math.max(1, maxLines))
    const size = Math.ceil(lines.length / count)
    for (let i = 0; i < lines.length; i += size) groups.push(lines.slice(i, i + size))
  }
  return groups
}

export function songFooter(song: Song): string {
  return [song.title, song.authors, song.copyright, song.ccliNumber ? `CCLI ${song.ccliNumber}` : '']
    .filter(Boolean)
    .join('  ·  ')
}

export function buildSongSlides(song: Song, options: Partial<SlideOptions> = {}): Slide[] {
  const { maxLines } = { ...defaults, ...options }
  const footer = songFooter(song)
  const slides: Slide[] = []
  for (const section of orderedSections(song)) {
    const label = sectionLabel(section.type, section.number)
    for (const lines of splitSection(section.body, maxLines)) {
      slides.push({
        id: `${song.id}:${slides.length}`,
        sectionType: section.type,
        label,
        lines,
        footer
      })
    }
  }
  return slides
}

/** A one-off slide from typed text, e.g. an announcement. */
export function buildTextSlides(text: string, maxLines = 6): Slide[] {
  return splitSection(text, maxLines).map((lines, i) => ({
    id: `quick:${Date.now()}:${i}`,
    sectionType: null,
    label: 'Text',
    lines,
    footer: ''
  }))
}
