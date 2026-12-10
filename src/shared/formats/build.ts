import type { SectionType } from '../types'
import type { Header } from './headers'

/** A song read from a file, before it gets ids and is saved. */
export interface ParsedSong {
  title: string
  authors: string
  copyright: string
  ccliNumber: string
  defaultKey: string
  tempo: number | null
  language: string
  tags: string[]
  sections: ParsedSection[]
  /** Indexes into sections, in the order they are sung. */
  order: number[]
  /** Name of the format it was read from, e.g. "ChordPro". */
  format: string
  /** Things the user may want to check, e.g. "No section headings found". */
  warnings: string[]
  /** The printed songbook and number, from ChordPro {meta: songbook DN5} and {meta: number 113}. */
  songbook?: { code: string; number: string }
}

export interface ParsedSection {
  type: SectionType
  number: number | null
  label: string
  body: string
}

export function emptyParsedSong(format: string): ParsedSong {
  return {
    title: '',
    authors: '',
    copyright: '',
    ccliNumber: '',
    defaultKey: '',
    tempo: null,
    language: '',
    tags: [],
    sections: [],
    order: [],
    format,
    warnings: []
  }
}

/** The pieces a lyric parser emits, in reading order. */
export type Block =
  | { kind: 'header'; header: Header }
  /** Lines with inline chords. Each paragraph becomes a slide. */
  | { kind: 'paragraph'; lines: string[] }
  /** "Sing the chorus again here" (ChordPro {chorus}, or a heading with no text). */
  | { kind: 'repeat'; type: SectionType; number: number | null }

interface Group {
  header: Header | null
  paragraphs: string[][]
}

const sameKey = (s: ParsedSection, h: Pick<Header, 'type' | 'number' | 'label'>): boolean =>
  s.type === h.type && s.number === h.number && s.label === h.label

/**
 * Turn blocks into sections and a singing order.
 * - A heading starts a section; following paragraphs are its slides.
 * - A heading that repeats an earlier one with no text (or the same text) sings it again.
 * - Without any headings, each paragraph is a section: one that appears more than once
 *   becomes the Chorus, the rest are numbered verses.
 */
export function buildSections(blocks: Block[]): { sections: ParsedSection[]; order: number[]; hadHeadings: boolean } {
  const hadHeadings = blocks.some((b) => b.kind === 'header')
  const groups: (Group | { repeat: { type: SectionType; number: number | null } })[] = []
  let current: Group | null = null
  for (const block of blocks) {
    if (block.kind === 'header') {
      current = { header: block.header, paragraphs: [] }
      groups.push(current)
    } else if (block.kind === 'repeat') {
      current = null
      groups.push({ repeat: { type: block.type, number: block.number } })
    } else if (block.lines.length > 0) {
      if (current) current.paragraphs.push(block.lines)
      else groups.push({ header: null, paragraphs: [block.lines] })
    }
  }

  const sections: ParsedSection[] = []
  const order: number[] = []
  const auto = new Set<number>()
  const uses = new Map<number, number>()
  const use = (index: number, times = 1): void => {
    for (let i = 0; i < times; i++) order.push(index)
    uses.set(index, (uses.get(index) ?? 0) + times)
  }

  for (const group of groups) {
    if ('repeat' in group) {
      const { type, number } = group.repeat
      let found = -1
      for (let i = sections.length - 1; i >= 0; i--) {
        if (sections[i].type === type && (number === null || sections[i].number === number)) {
          found = i
          break
        }
      }
      if (found >= 0) use(found)
      continue
    }
    const body = group.paragraphs.map((p) => p.join('\n')).join('\n\n')
    if (group.header) {
      const { header } = group
      const existing = sections.findIndex((s) => sameKey(s, header) && (body === '' || s.body === body))
      if (existing >= 0) {
        use(existing, header.repeat)
        continue
      }
      if (body === '') continue
      sections.push({ type: header.type, number: header.number, label: header.label, body })
      use(sections.length - 1, header.repeat)
    } else {
      const existing = sections.findIndex((s, i) => auto.has(i) && s.body === body)
      if (existing >= 0) {
        use(existing)
        continue
      }
      sections.push({ type: 'verse', number: null, label: '', body })
      auto.add(sections.length - 1)
      use(sections.length - 1)
    }
  }

  // Name the sections that had no heading.
  const hasChorus = sections.some((s, i) => !auto.has(i) && s.type === 'chorus')
  let verse = Math.max(0, ...sections.filter((s, i) => !auto.has(i) && s.type === 'verse').map((s) => s.number ?? 0))
  let chorusDone = hasChorus
  sections.forEach((s, i) => {
    if (!auto.has(i)) return
    if (!chorusDone && (uses.get(i) ?? 0) > 1) {
      s.type = 'chorus'
      chorusDone = true
    } else {
      s.number = ++verse
    }
  })
  // A single verse does not need a number.
  const verses = sections.filter((s) => s.type === 'verse')
  if (verses.length === 1 && auto.size > 0 && auto.has(sections.indexOf(verses[0]))) verses[0].number = null

  return { sections, order, hadHeadings }
}

/** Split lines into paragraphs on blank lines. */
export function paragraphs(lines: string[]): string[][] {
  const out: string[][] = []
  let current: string[] = []
  for (const line of lines) {
    if (line.trim() === '') {
      if (current.length) out.push(current)
      current = []
    } else current.push(line.trimEnd())
  }
  if (current.length) out.push(current)
  return out
}
