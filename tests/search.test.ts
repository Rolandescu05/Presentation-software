import { describe, expect, it } from 'vitest'
import { matchScore, queryWords, searchKey, searchSongs, type Searchable } from '../src/shared/search'

const song = (title: string, lyrics = '', info = ''): Searchable & { title: string } => ({
  title,
  titleKey: searchKey(title),
  infoKey: searchKey(info),
  lyricsKey: searchKey(lyrics)
})

describe('searchKey', () => {
  it('drops Hungarian and Romanian accents, both comma and cedilla forms', () => {
    expect(searchKey('Összes nép, ŐRÜLJ!')).toBe('osszes nep orulj')
    expect(searchKey('Să știi, țară; şi ţie')).toBe('sa stii tara si tie')
    expect(searchKey('Înălțați, îndurare')).toBe('inaltati indurare')
  })

  it('removes chords without splitting words and joins apostrophes', () => {
    expect(searchKey('A[G]mazing [C]grace, how sweet')).toBe('amazing grace how sweet')
    expect(searchKey('Christ’s love')).toBe('christs love')
    expect(searchKey('Straße Łódź')).toBe('strasse lodz')
  })
})

describe('searchSongs', () => {
  const songs = [
    song('Hűséged nagy', 'Minden reggel új a kegyelem', 'Thomas Chisholm'),
    song('Áldjad ló lelkem', 'Összes néped dicsér'),
    song('Össze', 'nincs más'),
    song('Lumină în zori', 'Inima mea te laudă')
  ]

  it('finds titles and lyrics typed without accents', () => {
    expect(searchSongs(songs, 'osszes', 'all').map((s) => s.title)).toEqual(['Áldjad ló lelkem'])
    expect(searchSongs(songs, 'lumina', 'all').map((s) => s.title)).toEqual(['Lumină în zori'])
    expect(searchSongs(songs, 'inima LAUDA', 'all').map((s) => s.title)).toEqual(['Lumină în zori'])
  })

  it('lists title hits before lyric hits', () => {
    expect(searchSongs(songs, 'ossze', 'all').map((s) => s.title)).toEqual(['Össze', 'Áldjad ló lelkem'])
  })

  it('matches words in any order', () => {
    expect(searchSongs(songs, 'kegyelem reggel', 'lyrics').map((s) => s.title)).toEqual(['Hűséged nagy'])
  })

  it('limits the search to titles or lyrics', () => {
    expect(searchSongs(songs, 'ossze', 'title').map((s) => s.title)).toEqual(['Össze'])
    expect(searchSongs(songs, 'ossze', 'lyrics').map((s) => s.title)).toEqual(['Áldjad ló lelkem'])
    expect(searchSongs(songs, 'chisholm', 'title')).toEqual([])
    expect(searchSongs(songs, 'chisholm', 'all').map((s) => s.title)).toEqual(['Hűséged nagy'])
  })

  it('returns everything for an empty or punctuation-only query', () => {
    expect(searchSongs(songs, '  , ', 'all')).toHaveLength(4)
    expect(queryWords(' ,. ')).toEqual([])
  })

  it('scores a title that starts with the query highest', () => {
    const w = queryWords('lumina')
    expect(matchScore(song('Lumina'), w, 'all')).toBeGreaterThan(matchScore(song('O lumina'), w, 'all'))
  })
})
