import { describe, expect, it } from 'vitest'
import {
  bookPick,
  changePick,
  clampPick,
  MAX_RANGE_CHAPTERS,
  pickFromKeys,
  pickOptions,
  pickToReference,
  type VersePick
} from '../src/shared/bible/range'

// Psalms 117-119 have 2, 29 and 176 verses.
const psalms = Array.from({ length: 150 }, (_, i) => (i === 116 ? 2 : i === 117 ? 29 : i === 118 ? 176 : 20))
const ps119: VersePick = { book: 'Ps', fromChapter: 119, fromVerse: 1, toChapter: 119, toVerse: 176 }

describe('From/To verse picker', () => {
  it('offers every verse of a long chapter', () => {
    const o = pickOptions(ps119, psalms)
    expect(o.fromChapters).toHaveLength(150)
    expect(o.fromVerses).toHaveLength(176)
    expect(o.toVerses.at(-1)).toBe(176)
  })

  it('starts the end list at the start verse within one chapter', () => {
    const o = pickOptions({ ...ps119, fromVerse: 105 }, psalms)
    expect(o.toVerses[0]).toBe(105)
    expect(o.toChapters[0]).toBe(119)
    expect(o.toChapters).toHaveLength(MAX_RANGE_CHAPTERS)
  })

  it('selects a whole chapter when the start chapter changes', () => {
    expect(changePick(ps119, 'fromChapter', 117, psalms)).toEqual({
      book: 'Ps',
      fromChapter: 117,
      fromVerse: 1,
      toChapter: 117,
      toVerse: 2
    })
  })

  it('pulls the end along when the start moves past it', () => {
    const short = { ...ps119, toVerse: 8 }
    expect(changePick(short, 'fromVerse', 105, psalms)).toMatchObject({ fromVerse: 105, toVerse: 105 })
    expect(changePick(ps119, 'fromVerse', 105, psalms)).toMatchObject({ fromVerse: 105, toVerse: 176 })
  })

  it('runs to the last verse of a new end chapter', () => {
    const p = changePick({ ...ps119, fromChapter: 117, toChapter: 117, toVerse: 2 }, 'toChapter', 118, psalms)
    expect(p).toMatchObject({ fromChapter: 117, toChapter: 118, toVerse: 29 })
    expect(pickToReference(p).ranges).toEqual([{ startChapter: 117, startVerse: 1, endChapter: 118, endVerse: 29 }])
  })

  it('keeps picks inside the book and the end after the start', () => {
    expect(clampPick({ book: 'Ps', fromChapter: 200, fromVerse: 50, toChapter: 1, toVerse: 1 }, psalms)).toEqual({
      book: 'Ps',
      fromChapter: 150,
      fromVerse: 20,
      toChapter: 150,
      toVerse: 20
    })
    expect(clampPick({ ...ps119, fromChapter: 100, toChapter: 140 }, psalms).toChapter).toBe(109)
  })

  it('follows the selected verses and new books', () => {
    expect(pickFromKeys('John', [3018, 3016, 4002])).toEqual({
      book: 'John',
      fromChapter: 3,
      fromVerse: 16,
      toChapter: 4,
      toVerse: 2
    })
    expect(pickFromKeys('John', [])).toBeNull()
    expect(bookPick('Jude', [25])).toEqual({ book: 'Jude', fromChapter: 1, fromVerse: 1, toChapter: 1, toVerse: 25 })
  })
})
