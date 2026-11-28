import type { Slide } from '../types'
import { formatRanges, formatReference, referenceFromVerses, verseKey } from './reference'
import type { ScriptureColumn, ScriptureLayout, Verse } from './types'

export interface PassageForSlides {
  abbrev: string
  language: string
  /** This translation's name for the book. */
  bookName: string
  verses: Verse[]
}

export interface ScriptureSlideOptions {
  layout: ScriptureLayout
  /** 0 = automatic: as many verses as fit comfortably. */
  versesPerSlide: number
}

/** Characters per slide that still read well from the back row, by number of translations. */
function charBudget(columns: number, layout: ScriptureLayout): number {
  if (columns <= 1) return 460
  if (layout === 'stacked') return columns === 2 ? 230 : 150
  return columns === 2 ? 300 : 190
}

/**
 * Splits one verse into `parts` pieces of about equal length, breaking after a
 * sentence (. ! ? ; :) where it can, then after a comma, then between words.
 * Returns fewer pieces when the text has too few spaces.
 */
export function splitVerseText(text: string, parts: number): string[] {
  const t = text.trim()
  if (parts <= 1) return [t]
  const pieces: string[] = []
  let start = 0
  for (let k = 1; k < parts; k++) {
    const left = parts - k + 1
    const share = (t.length - start) / left
    const target = start + share
    let best = -1
    let bestCost = Infinity
    for (let i = start + 1; i < t.length - 1; i++) {
      if (t[i] !== ' ') continue
      const before = t[i - 1]
      const weight = /[.!?;:]/.test(before) ? 0 : /[,–—)»”"]/.test(before) ? 0.25 : 0.6
      const cost = Math.abs(i - target) / share + weight
      if (cost < bestCost) {
        bestCost = cost
        best = i
      }
    }
    if (best < 0) break
    pieces.push(t.slice(start, best).trim())
    start = best + 1
  }
  pieces.push(t.slice(start).trim())
  return pieces.filter((p) => p !== '')
}

/** One verse, or one part of a verse that was too long for a slide. */
interface Piece {
  verse: Verse
  part?: { index: number; count: number }
}

/** How much longer than the budget a verse may be before it is split: a little over still reads well smaller. */
const SPLIT_SLACK = 1.15

/**
 * Turns a passage in one or more translations into slides. Verses line up by
 * chapter and verse number, so each slide shows the same verses in every
 * translation. The first translation decides which verses exist. A verse too
 * long for one slide is split over several, in every translation alike.
 */
export function buildScriptureSlides(book: string, passages: PassageForSlides[], options: ScriptureSlideOptions): Slide[] {
  const primary = passages[0]
  if (!primary || primary.verses.length === 0) return []
  const lookup = passages.map((p) => new Map(p.verses.map((v) => [verseKey(v.chapter, v.verse), v])))

  const groups: Piece[][] = []
  const budget = charBudget(passages.length, options.layout)
  let current: Piece[] = []
  let size = 0
  const flush = (): void => {
    if (current.length) groups.push(current)
    current = []
    size = 0
  }
  for (const verse of primary.verses) {
    const key = verseKey(verse.chapter, verse.verse)
    const length = Math.max(...lookup.map((m) => m.get(key)?.text.length ?? 0))
    if (length > budget * SPLIT_SLACK) {
      // Too long for one slide: the verse gets slides of its own.
      flush()
      const count = Math.ceil(length / budget)
      for (let index = 0; index < count; index++) groups.push([{ verse, part: { index, count } }])
      continue
    }
    const full =
      current.length > 0 &&
      (options.versesPerSlide > 0
        ? current.length >= options.versesPerSlide
        : size + length > budget || current.length >= 6 || current[0].verse.chapter !== verse.chapter)
    if (full) flush()
    current.push({ verse })
    size += length
  }
  flush()

  // Each translation's text of a split verse, cut once and shared by its slides.
  const splitCache = new Map<string, string[]>()
  const textFor = (pi: number, piece: Piece): string => {
    const text = lookup[pi].get(verseKey(piece.verse.chapter, piece.verse.verse))?.text ?? ''
    if (!piece.part) return text
    const cacheKey = `${pi}:${piece.verse.chapter}:${piece.verse.verse}`
    let parts = splitCache.get(cacheKey)
    if (!parts) {
      parts = splitVerseText(text, piece.part.count)
      splitCache.set(cacheKey, parts)
    }
    return parts[piece.part.index] ?? ''
  }

  return groups.map((group, i) => {
    const verses = group.map((p) => p.verse)
    const ref = referenceFromVerses(book, verses)
    const part = group.length === 1 ? group[0].part : undefined
    const columns: ScriptureColumn[] = passages.map((p, pi) => ({
      abbrev: p.abbrev,
      language: p.language,
      reference: formatReference(ref, p.bookName, p.language),
      verses: group.map((piece) => ({
        chapter: piece.verse.chapter,
        verse: piece.verse.verse,
        text: textFor(pi, piece),
        ...(piece.part ? { part: piece.part } : {})
      }))
    }))
    const keys = verses.map((v) => verseKey(v.chapter, v.verse)).join('.')
    const label = formatRanges(ref.ranges, primary.language)
    return {
      id: `bible:${book}:${keys}${part ? `~${part.index}` : ''}:${i}`,
      sectionType: null,
      label: part ? `${label} (${part.index + 1}/${part.count})` : label,
      lines: group.map((piece) => textFor(0, piece)),
      footer: '',
      scripture: { layout: options.layout, columns }
    }
  })
}
