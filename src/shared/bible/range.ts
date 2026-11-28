import type { BibleReference } from './types'

/** The reader shows at most this many chapters at once, so a From/To range spans no more. */
export const MAX_RANGE_CHAPTERS = 10

/** What the From/To pickers hold: one continuous run of verses in one book. */
export interface VersePick {
  book: string
  fromChapter: number
  fromVerse: number
  toChapter: number
  toVerse: number
}

export type PickField = 'fromChapter' | 'fromVerse' | 'toChapter' | 'toVerse'

/** The last verse of a chapter, from a list where index 0 is chapter 1. */
export function lastVerse(counts: number[], chapter: number): number {
  return Math.max(1, counts[chapter - 1] ?? 1)
}

/** Choices for each picker, given the rest of the pick. */
export function pickOptions(
  pick: VersePick,
  counts: number[]
): { fromChapters: number[]; fromVerses: number[]; toChapters: number[]; toVerses: number[] } {
  const chapters = Math.max(1, counts.length)
  const span = (a: number, b: number): number[] => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i)
  return {
    fromChapters: span(1, chapters),
    fromVerses: span(1, lastVerse(counts, pick.fromChapter)),
    toChapters: span(pick.fromChapter, Math.min(chapters, pick.fromChapter + MAX_RANGE_CHAPTERS - 1)),
    toVerses: span(pick.toChapter === pick.fromChapter ? pick.fromVerse : 1, lastVerse(counts, pick.toChapter))
  }
}

/**
 * Changes one picker and keeps the range valid, the way OpenLP does: a new
 * start chapter selects that whole chapter, a later start verse pulls the end
 * along with it, and a new end chapter runs to its last verse.
 */
export function changePick(pick: VersePick, field: PickField, value: number, counts: number[]): VersePick {
  const next = { ...pick }
  switch (field) {
    case 'fromChapter':
      next.fromChapter = value
      next.fromVerse = 1
      next.toChapter = value
      next.toVerse = lastVerse(counts, value)
      break
    case 'fromVerse':
      next.fromVerse = value
      if (next.toChapter === next.fromChapter && next.toVerse < value) next.toVerse = value
      break
    case 'toChapter':
      next.toChapter = value
      next.toVerse = lastVerse(counts, value)
      break
    case 'toVerse':
      next.toVerse = value
      break
  }
  return clampPick(next, counts)
}

/** Pulls a pick back inside the book, with the end never before the start. */
export function clampPick(pick: VersePick, counts: number[]): VersePick {
  const chapters = Math.max(1, counts.length)
  const fromChapter = Math.min(Math.max(1, pick.fromChapter), chapters)
  const fromVerse = Math.min(Math.max(1, pick.fromVerse), lastVerse(counts, fromChapter))
  const toChapter = Math.min(Math.max(fromChapter, pick.toChapter), chapters, fromChapter + MAX_RANGE_CHAPTERS - 1)
  const minTo = toChapter === fromChapter ? fromVerse : 1
  const toVerse = Math.min(Math.max(minTo, pick.toVerse), lastVerse(counts, toChapter))
  return { book: pick.book, fromChapter, fromVerse, toChapter, toVerse }
}

/** The whole first chapter of a book. */
export function bookPick(book: string, counts: number[]): VersePick {
  return { book, fromChapter: 1, fromVerse: 1, toChapter: 1, toVerse: lastVerse(counts, 1) }
}

/** Spans verse keys (chapter * 1000 + verse) from the first to the last. */
export function pickFromKeys(book: string, keys: number[]): VersePick | null {
  if (keys.length === 0) return null
  const first = Math.min(...keys)
  const last = Math.max(...keys)
  return {
    book,
    fromChapter: Math.floor(first / 1000),
    fromVerse: first % 1000,
    toChapter: Math.floor(last / 1000),
    toVerse: last % 1000
  }
}

export function pickToReference(pick: VersePick): BibleReference {
  return {
    book: pick.book,
    ranges: [{ startChapter: pick.fromChapter, startVerse: pick.fromVerse, endChapter: pick.toChapter, endVerse: pick.toVerse }]
  }
}

export function samePick(a: VersePick | null, b: VersePick | null): boolean {
  return (
    !!a &&
    !!b &&
    a.book === b.book &&
    a.fromChapter === b.fromChapter &&
    a.fromVerse === b.fromVerse &&
    a.toChapter === b.toChapter &&
    a.toVerse === b.toVerse
  )
}
