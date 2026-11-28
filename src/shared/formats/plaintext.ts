import { chordLineToInline, isChordLine, mergeChordLine } from '../chords'
import { buildSections, emptyParsedSong, type Block, type ParsedSong } from './build'
import { parseHeader, type HeaderOptions } from './headers'

/**
 * Turn lyric lines into blocks: headings, paragraphs and chords.
 * Handles chords written above the lyrics (as on most chord websites) and
 * inline [G] chords, and hymn-style "1. First line" verse numbers.
 */
export function linesToBlocks(lines: string[], options: HeaderOptions = {}): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  const flush = (): void => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', lines: paragraph })
    paragraph = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\t/g, '    ').trimEnd()
    if (line.trim() === '') {
      flush()
      continue
    }
    const header = parseHeader(line, options)
    if (header) {
      flush()
      blocks.push({ kind: 'header', header })
      continue
    }
    if (isChordLine(line)) {
      const next = lines[i + 1]?.replace(/\t/g, '    ').trimEnd()
      if (next && next.trim() && !isChordLine(next) && !parseHeader(next, options)) {
        paragraph.push(mergeChordLine(line, next))
        i++
      } else paragraph.push(chordLineToInline(line))
      continue
    }
    // "1. Csendes reggel" at the start of a paragraph: verse 1, without the number.
    const numbered = paragraph.length === 0 ? /^(\d{1,2})\.\s+(\S.*)$/.exec(line) : null
    if (numbered) {
      blocks.push({ kind: 'header', header: { type: 'verse', number: Number(numbered[1]), label: '', repeat: 1 } })
      paragraph.push(numbered[2])
      continue
    }
    paragraph.push(line)
  }
  flush()
  return blocks
}

const META = /^(title|cim|cím|titlu|author|authors|artist|szerzo|szerző|autor|autori|words|music|key|hangnem|tonalitate|tempo|bpm|copyright|ccli)\s*:\s*(.+)$/i

/**
 * Plain text lyrics, as pasted from a website, a Word document or a SongSelect
 * text download. The first line becomes the title when it stands on its own.
 */
export function parsePlainText(text: string, fallbackTitle = ''): ParsedSong {
  const song = emptyParsedSong('Plain text')
  let lines = text.replace(/\r\n?/g, '\n').split('\n')

  // Metadata lines at the top: "Title: ...", "Key: G".
  while (lines.length) {
    const match = META.exec(lines[0].trim())
    if (!match) break
    const value = match[2].trim()
    const key = match[1].toLowerCase()
    if (/^(title|cim|cím|titlu)$/.test(key)) song.title = value
    else if (/^(key|hangnem|tonalitate)$/.test(key)) song.defaultKey = value
    else if (/^(tempo|bpm)$/.test(key)) song.tempo = Number.parseInt(value, 10) || null
    else if (key === 'copyright') song.copyright = value
    else if (key === 'ccli') song.ccliNumber = value.replace(/\D/g, '')
    else song.authors = song.authors ? `${song.authors}, ${value}` : value
    lines = lines.slice(1)
  }

  // SongSelect text files end with "CCLI Song # 123", authors, copyright and licence lines.
  const ccliAt = lines.findIndex((l) => /^CCLI Song\s*#?\s*\d+/i.test(l.trim()))
  if (ccliAt >= 0) {
    song.ccliNumber = /(\d+)/.exec(lines[ccliAt])?.[1] ?? ''
    const tail = lines.slice(ccliAt + 1).map((l) => l.trim()).filter(Boolean)
    for (const line of tail) {
      if (/^(©|\(c\)|copyright)/i.test(line)) song.copyright = line.replace(/^(\(c\)|copyright)\s*/i, '© ').replace(/^©\s*©/, '©')
      else if (/^(for use solely|ccli licen[cs]e|note:|terms of use)/i.test(line)) continue
      else if (!song.authors) song.authors = line
    }
    lines = lines.slice(0, ccliAt)
  }

  // Title: a first line on its own, followed by a blank line and more text.
  const firstAt = lines.findIndex((l) => l.trim() !== '')
  if (!song.title && firstAt >= 0) {
    const first = lines[firstAt].trim()
    const next = lines[firstAt + 1]
    const rest = lines.slice(firstAt + 1).some((l) => l.trim() !== '')
    if ((next === undefined || next.trim() === '') && rest && !parseHeader(first) && !isChordLine(first) && first.length <= 80) {
      song.title = first
      lines = lines.slice(firstAt + 1)
    }
  }
  if (!song.title) song.title = fallbackTitle

  const { sections, order, hadHeadings } = buildSections(linesToBlocks(lines))
  song.sections = sections
  song.order = order
  if (!song.title) {
    const firstLine = sections[0]?.body.split('\n')[0] ?? ''
    song.title = firstLine.replace(/\[[^\]]*\]/g, '').replace(/[,.;:!?]+$/, '').trim() || 'Untitled song'
  }
  if (!hadHeadings && sections.length > 1) song.warnings.push('No section headings found, so sections were guessed.')
  return song
}
