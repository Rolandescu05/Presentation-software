import { sectionLabel } from './sections'
import type { Slide, SlideStyle, Song, SongBackground, SongSection, SongStyle } from './types'

/** URL scheme the main process serves library media (background images) from. */
export const MEDIA_SCHEME = 'media'

export function mediaUrl(file: string): string {
  return `${MEDIA_SCHEME}://library/${encodeURIComponent(file)}`
}

export function backgroundCss(background: SongBackground): string {
  switch (background.kind) {
    case 'colour':
      return background.colour
    case 'gradient':
      return `linear-gradient(180deg, ${background.from} 0%, ${background.to} 100%)`
    case 'image': {
      const dim = Math.min(0.85, Math.max(0, background.dim))
      return `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), url("${mediaUrl(background.file)}") center / cover no-repeat, #000`
    }
    case 'video':
      // Videos are drawn by a <video> element; this is what shows while it loads.
      return '#000'
  }
}

/** A song's look as slide style, leaving out whatever follows the default theme. */
export function resolveSlideStyle(style: SongStyle | undefined): SlideStyle | undefined {
  if (!style) return undefined
  const out: SlideStyle = {}
  if (style.fontSize) out.fontSize = style.fontSize
  if (style.textColour) out.textColour = style.textColour
  if (style.uppercase) out.uppercase = true
  if (style.background) out.background = style.background
  return Object.keys(out).length ? out : undefined
}

export interface SlideOptions {
  /** Split a section into slides of at most this many lines. Blank lines always split. */
  maxLines: number
}

const defaults: SlideOptions = { maxLines: 4 }

/** Section order to sing in: the arrangement if it has one, otherwise as written. */
export function orderedSections(song: Song, arrangementId?: string | null): SongSection[] {
  const byId = new Map(song.sections.map((s) => [s.id, s]))
  const chosen = arrangementId ? song.arrangements?.find((a) => a.id === arrangementId)?.order : undefined
  const ordered = (chosen ?? song.arrangement).map((id) => byId.get(id)).filter((s): s is SongSection => !!s)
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

export function buildSongSlides(
  song: Song,
  options: Partial<SlideOptions> & { arrangementId?: string | null } = {}
): Slide[] {
  const { maxLines } = { ...defaults, ...(song.style?.linesPerSlide ? { maxLines: song.style.linesPerSlide } : {}), ...options }
  const footer = songFooter(song)
  const style = resolveSlideStyle(song.style)
  const slides: Slide[] = []
  for (const section of orderedSections(song, options.arrangementId)) {
    const label = section.label || sectionLabel(section.type, section.number)
    for (const lines of splitSection(section.body, maxLines)) {
      slides.push({
        id: `${song.id}:${slides.length}`,
        sectionType: section.type,
        label,
        lines,
        footer,
        ...(style ? { style } : {})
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
