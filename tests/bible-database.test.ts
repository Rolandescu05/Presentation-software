import { describe, expect, it } from 'vitest'
import {
  deleteTranslation,
  ftsQuery,
  getBiblePrefs,
  getPassage,
  getVerseCounts,
  listTranslations,
  openBibleDatabase,
  saveTranslation,
  searchVerses,
  setBiblePrefs
} from '../src/main/bible/database'
import type { ParsedBible } from '../src/main/bible/import'
import { BookIndex, parseReference } from '../src/shared/bible/reference'
import { buildScriptureSlides } from '../src/shared/bible/slides'

const hungarian: ParsedBible = {
  format: 'Zefania XML',
  name: 'Károli (test)',
  abbrev: 'KAR',
  language: 'hu',
  copyright: 'Public domain',
  warnings: [],
  books: [
    {
      osis: 'John',
      name: 'János',
      short: 'Jn',
      verses: [
        { chapter: 3, verse: 16, text: 'Mert úgy szerette Isten e világot, hogy az ő egyszülött Fiát adta.' },
        { chapter: 3, verse: 17, text: 'Mert nem azért küldte az Isten az ő Fiát a világra.' },
        { chapter: 3, verse: 18, text: 'A ki hiszen ő benne, nem kárhoztatik.' },
        { chapter: 4, verse: 1, text: 'Mikor azért megtudta az Úr.' }
      ]
    },
    { osis: 'Ps', name: '', short: '', verses: [{ chapter: 23, verse: 1, text: 'Az Úr az én pásztorom; nem szűkölködöm.' }] }
  ]
}

const romanian: ParsedBible = {
  ...hungarian,
  name: 'Cornilescu (test)',
  abbrev: 'COR',
  language: 'ro',
  books: [
    {
      osis: 'John',
      name: 'Ioan',
      short: 'In',
      verses: [
        { chapter: 3, verse: 16, text: 'Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu.' },
        { chapter: 3, verse: 17, text: 'Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume.' }
      ]
    }
  ]
}

const meta = (b: ParsedBible) => ({ name: b.name, abbrev: b.abbrev, language: b.language, copyright: b.copyright })

describe('Bible database', () => {
  const db = openBibleDatabase(':memory:')
  const hu = saveTranslation(db, hungarian, meta(hungarian), 'karoli.xml')
  const ro = saveTranslation(db, romanian, meta(romanian), 'cornilescu.xml')

  it('saves translations with their books', () => {
    const list = listTranslations(db)
    expect(list.map((t) => t.abbrev)).toEqual(['KAR', 'COR'])
    expect(list[0].verseCount).toBe(5)
    expect(list[0].books.map((b) => [b.osis, b.name, b.chapters])).toEqual([
      ['Ps', 'Zsoltárok', 23],
      ['John', 'János', 4]
    ])
  })

  it('reads passages across chapters, in order and without repeats', () => {
    const index = new BookIndex()
    const r = parseReference('Jn 3,17-4,1; 3,16-17', index, ['hu'])
    if (!r.ok) throw new Error(r.error)
    expect(getPassage(db, hu.id, r.reference).verses.map((v) => `${v.chapter}:${v.verse}`)).toEqual(['3:17', '3:18', '4:1', '3:16'])
  })

  it('reports the last verse of each chapter for the range pickers', () => {
    expect(getVerseCounts(db, hu.id, 'John')).toEqual([0, 0, 18, 1])
    expect(getVerseCounts(db, hu.id, 'Gen')).toEqual([])
  })

  it('searches without accents', () => {
    expect(searchVerses(db, hu.id, 'pasztorom').map((h) => h.book)).toEqual(['Ps'])
    expect(searchVerses(db, ro.id, 'iubit dumnez').map((h) => h.verse)).toEqual([16])
    expect(searchVerses(db, hu.id, '"; DROP')).toEqual([])
    expect(ftsQuery('  ')).toBeNull()
  })

  it('lines up translations side by side on slides', () => {
    const ref = { book: 'John', ranges: [{ startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 18 }] }
    const passages = [hu, ro].map((t) => ({
      abbrev: t.abbrev,
      language: t.language,
      bookName: t.books.find((b) => b.osis === 'John')!.name,
      verses: getPassage(db, t.id, ref).verses
    }))
    const slides = buildScriptureSlides('John', passages, { layout: 'columns', versesPerSlide: 1 })
    expect(slides).toHaveLength(3)
    expect(slides[0].scripture!.columns.map((c) => c.reference)).toEqual(['János 3,16', 'Ioan 3:16'])
    // Romanian has no verse 18 in this test text: the column stays, empty.
    expect(slides[2].scripture!.columns[1].verses[0].text).toBe('')
    expect(slides[0].footer).toBe('')
    const auto = buildScriptureSlides('John', passages, { layout: 'columns', versesPerSlide: 0 })
    expect(auto).toHaveLength(1)
    expect(auto[0].label).toBe('3,16–18')
  })

  it('remembers which translations are shown, and forgets deleted ones', () => {
    setBiblePrefs(db, { selected: [hu.id, ro.id, 'missing'], layout: 'stacked', versesPerSlide: 2 })
    expect(getBiblePrefs(db)).toEqual({ selected: [hu.id, ro.id], layout: 'stacked', versesPerSlide: 2 })
    deleteTranslation(db, ro.id)
    expect(getBiblePrefs(db).selected).toEqual([hu.id])
    expect(listTranslations(db)).toHaveLength(1)
    expect(searchVerses(db, ro.id, 'iubit')).toEqual([])
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM verses_fts').get() as { count: number }
    expect(count).toBe(5)
  })
})
