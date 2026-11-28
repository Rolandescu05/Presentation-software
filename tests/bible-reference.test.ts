import { describe, expect, it } from 'vitest'
import { BookIndex, formatRanges, parseReference, referenceFromVerses } from '../src/shared/bible/reference'

const index = new BookIndex()
const hu = ['hu', 'ro', 'en']
const ro = ['ro', 'hu', 'en']
const en = ['en', 'hu', 'ro']

function parse(input: string, langs = hu) {
  const r = parseReference(input, index, langs)
  if (!r.ok) throw new Error(`${input}: ${r.error}`)
  return r.reference
}

describe('book names', () => {
  it.each([
    ['1Móz', 'Gen'],
    ['1 Moz', 'Gen'],
    ['I. Mózes', 'Gen'],
    ['Zsolt', 'Ps'],
    ['Csel', 'Acts'],
    ['ApCsel', 'Acts'],
    ['Jn', 'John'],
    ['Ján', 'John'],
    ['Jón', 'Jonah'],
    ['Ézs', 'Isa'],
    ['Ezsd', 'Ezra'],
    ['Ez', 'Ezek'],
    ['Róm', 'Rom'],
    ['1Kor', '1Cor'],
    ['II Kor', '2Cor'],
    ['Zsid', 'Heb'],
    ['Jel', 'Rev'],
    ['Ioan', 'John'],
    ['In', 'John'],
    ['Fapte', 'Acts'],
    ['Psalmii', 'Ps'],
    ['1 Împărați', '1Kgs'],
    ['1 Imparati', '1Kgs'],
    ['Țef', 'Zeph'],
    ['Apocalipsa', 'Rev'],
    ['Genesis', 'Gen'],
    ['Song of Songs', 'Song'],
    ['1 John', '1John'],
    ['Phil', 'Phil'],
    ['Is', 'Isa'],
    ['Iov', 'Job']
  ])('%s → %s', (name, osis) => {
    expect(index.find(name, hu)).toBe(osis)
  })

  it('lets the first language decide between clashing abbreviations', () => {
    expect(index.find('Jud', ro)).toBe('Judg')
    expect(index.find('Jud', en)).toBe('Jude')
  })

  it('falls back to the best prefix', () => {
    expect(index.find('Zsol', hu)).toBe('Ps')
    expect(index.find('Ioa', ro)).toBe('John')
    expect(index.find('J', hu)).toBeNull()
  })

  it('suggests books in the preferred language', () => {
    const s = index.suggest('Jo', hu)
    expect(s[0].name).toMatch(/^J/)
    expect(index.suggest('1k', hu).map((b) => b.osis)).toEqual(expect.arrayContaining(['1Kgs', '1Cor']))
    expect(index.suggest('ioa', ro)[0]).toEqual({ osis: 'John', name: 'Ioan' })
  })

  it('uses a translation’s own book names', () => {
    const custom = new BookIndex([{ osis: 'Ps', language: 'hu', names: ['Zsoltárok könyve', 'Zsolt'] }])
    expect(custom.bookName('Ps', ['hu'])).toBe('Zsoltárok könyve')
    expect(custom.find('zsoltarok konyve', hu)).toBe('Ps')
  })
})

describe('references', () => {
  it('reads chapter and verse in every style', () => {
    const want = { book: 'John', ranges: [{ startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }] }
    expect(parse('Jn 3:16')).toEqual(want)
    expect(parse('Jn 3,16')).toEqual(want)
    expect(parse('Jn 3.16')).toEqual(want)
    expect(parse('Ioan 3 16', ro)).toEqual(want)
    expect(parse('Jn3:16')).toEqual(want)
    expect(parse('Jn. 3:16.')).toEqual(want)
  })

  it('reads whole chapters and chapter ranges', () => {
    expect(parse('Zsolt 23')).toEqual({ book: 'Ps', ranges: [{ startChapter: 23, startVerse: null, endChapter: 23, endVerse: null }] })
    expect(parse('Mt 5-7').ranges[0]).toEqual({ startChapter: 5, startVerse: null, endChapter: 7, endVerse: null })
    expect(parse('Ruth').ranges[0]).toEqual({ startChapter: 1, startVerse: null, endChapter: 1, endVerse: null })
  })

  it('reads ranges and lists', () => {
    expect(parse('1Móz 1,1-3')).toEqual({ book: 'Gen', ranges: [{ startChapter: 1, startVerse: 1, endChapter: 1, endVerse: 3 }] })
    expect(parse('Ioan 3 16-18', ro).ranges).toEqual([{ startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 18 }])
    expect(parse('Csel 2:1–4').ranges).toEqual([{ startChapter: 2, startVerse: 1, endChapter: 2, endVerse: 4 }])
    expect(parse('Mt 5,3.5.7-9').ranges.map((r) => [r.startVerse, r.endVerse])).toEqual([
      [3, 3],
      [5, 5],
      [7, 9]
    ])
    expect(parse('Rom 8:28, 31-39').ranges.map((r) => [r.startVerse, r.endVerse])).toEqual([
      [28, 28],
      [31, 39]
    ])
  })

  it('reads ranges across chapters and several parts', () => {
    expect(parse('Jn 3:16-4:2').ranges).toEqual([{ startChapter: 3, startVerse: 16, endChapter: 4, endVerse: 2 }])
    expect(parse('Ézs 53:1-5; 55:1').ranges).toHaveLength(2)
    expect(parse('Jn 3:16, 4:1').ranges[1]).toEqual({ startChapter: 4, startVerse: 1, endChapter: 4, endVerse: 1 })
  })

  it('explains what is wrong', () => {
    const bad = parseReference('Xyz 3:16', index, hu)
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.error).toContain('Xyz')
    const backwards = parseReference('Jn 3:18-16', index, hu)
    expect(backwards.ok).toBe(false)
  })

  it('formats in each language’s style', () => {
    const ref = parse('Jn 3:16-18, 20')
    expect(formatRanges(ref.ranges, 'en')).toBe('3:16–18, 20')
    expect(formatRanges(ref.ranges, 'hu')).toBe('3,16–18.20')
    expect(formatRanges(parse('Zsolt 23').ranges, 'hu')).toBe('23')
    expect(formatRanges(parse('Jn 3:36-4:2').ranges, 'ro')).toBe('3:36–4:2')
  })

  it('merges picked verses into ranges', () => {
    const ref = referenceFromVerses('John', [
      { chapter: 3, verse: 17 },
      { chapter: 3, verse: 16 },
      { chapter: 3, verse: 20 }
    ])
    expect(formatRanges(ref.ranges, 'en')).toBe('3:16–17, 20')
  })
})
