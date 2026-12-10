import { describe, expect, it } from 'vitest'
import { getLibrary, getSong, openDatabase, saveSong } from '../src/main/db/database'
import { importSongbookFiles, stableId } from '../src/main/db/songbooks'
import { searchSongs } from '../src/shared/search'
import { parseBookQuery, parseReviewNotes, refMatches } from '../src/shared/songbooks'

const hymn = (book: string, number: number, title: string): string => `{title: ${title}}
{meta: songbook ${book}}
{key: G}
{meta: number ${number}}

{start_of_verse}
[G]Első versszak szövege
{end_of_verse}

{start_of_chorus}
[C]Refrén egyszer leírva
{end_of_chorus}

{start_of_verse}
[G]Második versszak szövege
{end_of_verse}

{start_of_verse}
[G]Harmadik versszak szövege
{end_of_verse}
`

describe('book numbers in search', () => {
  it('reads book and number the way people type them', () => {
    expect(parseBookQuery('DN5 113')).toEqual({ book: 'dn5', number: '113' })
    expect(parseBookQuery('dn5/113')).toEqual({ book: 'dn5', number: '113' })
    expect(parseBookQuery('Gy 85')).toEqual({ book: 'gy', number: '85' })
    expect(parseBookQuery('Gy85')).toEqual({ book: 'gy', number: '85' })
    expect(parseBookQuery('DN 5 113')).toEqual({ book: 'dn5', number: '113' })
    expect(parseBookQuery('113')).toEqual({ book: '', number: '113' })
    expect(parseBookQuery('Áldott légy')).toBeNull()
  })

  it('matches codes, aliases and every edition of a series', () => {
    const dn5 = { code: 'DN5', number: '113' }
    const gye = { code: 'GYE', number: '85' }
    expect(refMatches(dn5, parseBookQuery('DN5 113')!)).toBe(true)
    expect(refMatches(dn5, parseBookQuery('DN 113')!)).toBe(true)
    expect(refMatches(dn5, parseBookQuery('DN4 113')!)).toBe(false)
    expect(refMatches(dn5, parseBookQuery('DN5 13')!)).toBe(false)
    expect(refMatches(gye, parseBookQuery('Gy 85')!)).toBe(true)
    expect(refMatches(gye, parseBookQuery('GYE 085')!)).toBe(true)
  })

  it('reads the conversion review notes', () => {
    const notes = parseReviewNotes('GYE 74: printed misprint\nDN5 090 Immánuel: ending incomplete\nrandom line\n')
    expect(notes.get('GYE 74')).toEqual(['printed misprint'])
    expect(notes.get('DN5 90')).toEqual(['ending incomplete'])
  })
})

describe('songbook import', () => {
  const db = openDatabase(':memory:')
  const files = [
    { name: 'chordpro/GYE/GYE 085 - Égi Atyánk.cho', text: hymn('GYE', 85, 'Égi Atyánk') },
    { name: 'chordpro/DN5/DN5 113 - Jó vagy hozzám.cho', text: hymn('DN5', 113, 'Jó vagy hozzám') },
    { name: 'chordpro/DN5/broken.cho', text: '{title: No book}\nla la' },
    { name: 'review-GYE.txt', text: 'GYE 85: a later verse has 41 syllables; check chord placement\n' }
  ]
  const result = importSongbookFiles(db, files, { replace: false })

  it('adds each book, its folder and its songs', () => {
    expect(result.books.map((b) => [b.code, b.name, b.added])).toEqual([
      ['GYE', 'Gyülekezeti énekeskönyv', 1],
      ['DN5', 'Dicsérem Neved 5', 1]
    ])
    expect(result.errors).toHaveLength(1)
    const library = getLibrary(db)
    expect(library.folders.map((f) => f.name)).toEqual(expect.arrayContaining(['Gyülekezeti énekeskönyv', 'Dicsérem Neved 5']))
    const song = library.songs.find((s) => s.title === 'Jó vagy hozzám')!
    expect(song.refs).toEqual([{ code: 'DN5', number: '113' }])
    expect(song.id).toBe(stableId('song:DN5:113'))
  })

  it('stores the refrain once and sings it after every verse', () => {
    const id = stableId('song:GYE:85')
    const song = getSong(db, id)!
    expect(song.sections.map((s) => `${s.type}${s.number ?? ''}`)).toEqual(['verse1', 'chorus', 'verse2', 'verse3'])
    const label = new Map(song.sections.map((s) => [s.id, `${s.type}${s.number ?? ''}`]))
    expect(song.arrangement.map((i) => label.get(i))).toEqual(['verse1', 'chorus', 'verse2', 'chorus', 'verse3', 'chorus'])
  })

  it('lists the songs flagged in the review', () => {
    expect(result.flagged).toEqual([
      { songId: stableId('song:GYE:85'), ref: 'GYE 85', title: 'Égi Atyánk', notes: ['a later verse has 41 syllables; check chord placement'] }
    ])
    expect(getLibrary(db).songs.find((s) => s.title === 'Égi Atyánk')!.reviewNote).toMatch(/syllables/)
  })

  it('finds songs by book and number', () => {
    const songs = getLibrary(db).songs
    expect(searchSongs(songs, 'DN5 113', 'all').map((s) => s.title)).toEqual(['Jó vagy hozzám'])
    expect(searchSongs(songs, 'Gy 85', 'title')[0].title).toBe('Égi Atyánk')
    expect(searchSongs(songs, '113', 'all')[0].title).toBe('Jó vagy hozzám')
  })

  it('leaves songs alone on a second import, or replaces the words and keeps the look', () => {
    const id = stableId('song:DN5:113')
    const song = getSong(db, id)!
    saveSong(db, { ...song, style: { ...song.style, fontSize: 90 } })
    const again = importSongbookFiles(db, files, { replace: false })
    expect(again.books.map((b) => [b.added, b.unchanged])).toEqual([[0, 1], [0, 1]])
    const changed = files.map((f) => ({ ...f, text: f.text.replace('Második', 'Javított második') }))
    const replaced = importSongbookFiles(db, changed, { replace: true })
    expect(replaced.books.map((b) => b.updated)).toEqual([1, 1])
    const after = getSong(db, id)!
    expect(after.style.fontSize).toBe(90)
    expect(after.sections.some((s) => s.body.includes('Javított'))).toBe(true)
    expect(getLibrary(db).songs.filter((s) => s.title === 'Jó vagy hozzám')).toHaveLength(1)
  })
})
