import { chordLineToInline, mergeChordLine } from '../chords'
import type { SectionType } from '../types'
import { emptyParsedSong, type ParsedSection, type ParsedSong } from './build'
import { child, parseXml, textOf } from './xml'

const CODES: Record<string, SectionType> = { V: 'verse', C: 'chorus', B: 'bridge', P: 'prechorus', T: 'tag', I: 'intro', E: 'ending', O: 'outro' }

export function isOpenSong(text: string): boolean {
  const head = text.slice(0, 4000)
  return /<song[\s>]/i.test(head) && !/openlyrics/i.test(head) && /<lyrics>/i.test(text)
}

interface Part {
  code: string
  section: ParsedSection
}

/** OpenSong song files (usually without a file extension). */
export function parseOpenSong(text: string): ParsedSong {
  const song = emptyParsedSong('OpenSong')
  const root = child(parseXml(text), 'song')
  song.title = textOf(child(root, 'title')).trim() || 'Untitled song'
  song.authors = textOf(child(root, 'author')).trim()
  song.copyright = textOf(child(root, 'copyright')).trim()
  song.ccliNumber = textOf(child(root, 'ccli')).trim()
  song.defaultKey = textOf(child(root, 'key')).trim()
  song.tempo = Number.parseInt(textOf(child(root, 'tempo')), 10) || null
  const theme = textOf(child(root, 'theme')).trim()
  if (theme) song.tags = theme.split(/[;,]/).map((t) => t.trim()).filter(Boolean)

  const parts: Part[] = []
  let code = ''
  let chordLine: string | null = null
  // Whether the pending chord line was already merged into a lyric line.
  let chordUsed = false
  const flushChords = (): void => {
    if (chordLine !== null && !chordUsed) add('', chordLineToInline(chordLine))
    chordLine = null
    chordUsed = false
  }
  // Lines of the current heading, by verse digit ("" for lines without one).
  let lines = new Map<string, string[]>()

  const flush = (): void => {
    if (!code && lines.size === 0) return
    for (const [digit, body] of lines) {
      const text = body.join('\n').replace(/\n{3,}/g, '\n\n').trim()
      if (!text) continue
      const full = digit ? `${code.replace(/\d+$/, '')}${digit}` : code || 'V'
      const match = /^([A-Za-z]+)(\d*)$/.exec(full)
      const letters = (match?.[1] ?? 'V').toUpperCase()
      const type = CODES[letters] ?? CODES[letters[0]] ?? 'verse'
      parts.push({
        code: full.toUpperCase(),
        section: { type, number: match?.[2] ? Number(match[2]) : null, label: CODES[letters] ? '' : full, body: text }
      })
    }
    lines = new Map()
  }
  const add = (digit: string, line: string): void => {
    if (!lines.has(digit)) lines.set(digit, [])
    lines.get(digit)!.push(line)
  }

  for (const raw of textOf(child(root, 'lyrics')).replace(/\r\n?/g, '\n').split('\n')) {
    const header = /^\s*\[([^\]]+)\]\s*$/.exec(raw)
    if (header) {
      flushChords()
      flush()
      code = header[1].trim()
      continue
    }
    if (raw.startsWith(';')) continue
    if (raw.startsWith('.')) {
      flushChords()
      chordLine = raw.slice(1)
      continue
    }
    const numbered = /^(\d)(.*)$/.exec(raw)
    const digit = numbered ? numbered[1] : ''
    let lyric = numbered ? numbered[2] : raw.replace(/^ /, '')
    if (lyric.trim() === '') {
      if (chordLine === null) add(digit, '')
      continue
    }
    if (chordLine !== null) {
      lyric = mergeChordLine(chordLine, lyric)
      chordUsed = true
      if (!numbered) chordLine = null
    }
    // "||" starts a new slide, "|" is a line break.
    for (const [i, piece] of lyric.split('||').entries()) {
      if (i > 0) add(digit, '')
      for (const l of piece.split('|')) if (l.trim()) add(digit, l.trim().replace(/_/g, ''))
    }
  }
  flushChords()
  flush()

  song.sections = parts.map((p) => p.section)
  const codes = parts.map((p) => p.code)
  const presentation = textOf(child(root, 'presentation')).trim().toUpperCase()
  const order = presentation
    .split(/[\s,]+/)
    .filter(Boolean)
    .flatMap((c) => {
      const exact = codes.indexOf(c)
      if (exact >= 0) return [exact]
      // "V" in the order means every numbered V verse.
      return codes.flatMap((x, i) => (new RegExp(`^${c}\\d+$`).test(x) ? [i] : []))
    })
  song.order = order.length ? order : parts.map((_, i) => i)
  return song
}
