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
 * Turns a passage in one or more translations into slides. Verses line up by
 * chapter and verse number, so each slide shows the same verses in every
 * translation. The first translation decides which verses exist.
 */
export function buildScriptureSlides(book: string, passages: PassageForSlides[], options: ScriptureSlideOptions): Slide[] {
  const primary = passages[0]
  if (!primary || primary.verses.length === 0) return []
  const lookup = passages.map((p) => new Map(p.verses.map((v) => [verseKey(v.chapter, v.verse), v])))

  const groups: Verse[][] = []
  const budget = charBudget(passages.length, options.layout)
  let current: Verse[] = []
  let size = 0
  for (const verse of primary.verses) {
    const key = verseKey(verse.chapter, verse.verse)
    const length = Math.max(...lookup.map((m) => m.get(key)?.text.length ?? 0))
    const full =
      current.length > 0 &&
      (options.versesPerSlide > 0
        ? current.length >= options.versesPerSlide
        : size + length > budget || current.length >= 6 || current[0].chapter !== verse.chapter)
    if (full) {
      groups.push(current)
      current = []
      size = 0
    }
    current.push(verse)
    size += length
  }
  if (current.length) groups.push(current)

  return groups.map((group, i) => {
    const ref = referenceFromVerses(book, group)
    const columns: ScriptureColumn[] = passages.map((p, pi) => ({
      abbrev: p.abbrev,
      language: p.language,
      reference: formatReference(ref, p.bookName, p.language),
      verses: group.map((v) => {
        const match = lookup[pi].get(verseKey(v.chapter, v.verse))
        return { chapter: v.chapter, verse: v.verse, text: match?.text ?? '' }
      })
    }))
    const keys = group.map((v) => verseKey(v.chapter, v.verse)).join('.')
    return {
      id: `bible:${book}:${keys}:${i}`,
      sectionType: null,
      label: formatRanges(ref.ranges, primary.language),
      lines: group.map((v) => v.text),
      footer: '',
      scripture: { layout: options.layout, columns }
    }
  })
}
