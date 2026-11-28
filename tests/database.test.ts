import { describe, expect, it } from 'vitest'
import {
  createFolder,
  deleteFolder,
  duplicateSong,
  getLibrary,
  getSetting,
  getSong,
  moveSong,
  openDatabase,
  saveSong,
  saveSongs,
  setSetting
} from '../src/main/db/database'
import { defaultSongStyle, type Song } from '../src/shared/types'
import { migrations } from '../src/main/db/migrations'

describe('database', () => {
  const db = openDatabase(':memory:')

  it('runs every migration', () => {
    expect(db.pragma('user_version', { simple: true })).toBe(migrations.length)
  })

  it('seeds a demo library with diacritics intact', () => {
    const library = getLibrary(db)
    expect(library.folders.map((f) => f.name)).toEqual(expect.arrayContaining(['Songs', 'Hungarian', 'Romanian']))
    const ro = library.songs.find((s) => s.language === 'ro')!
    expect(ro.title).toBe('Lumină în zori (demo)')
    const song = getSong(db, ro.id)!
    expect(song.sections.length).toBeGreaterThan(0)
    expect(song.arrangement.length).toBeGreaterThan(0)
    expect(song.sections.map((s) => s.body).join('\n')).toMatch(/ț/)
  })

  it('stores settings as JSON', () => {
    setSetting(db, 'outputs', { audience: { kind: 'off' } })
    expect(getSetting(db, 'outputs', null)).toEqual({ audience: { kind: 'off' } })
    expect(getSetting(db, 'missing', 42)).toBe(42)
  })

  const newSong = (id: string, title: string): Song => ({
    id,
    folderId: null,
    title,
    authors: 'Test',
    copyright: '',
    ccliNumber: '',
    defaultKey: 'G',
    language: 'hu',
    tempo: 90,
    tags: ['Karácsony'],
    style: { ...defaultSongStyle, fontSize: 120, background: { kind: 'colour', colour: '#102030' } },
    sections: [
      { id: `${id}-v1`, type: 'verse', number: 1, label: '', body: '[G]Áldott légy\nŐ szeret' },
      { id: `${id}-c`, type: 'chorus', number: null, label: 'Refrén', body: 'Hűséged nagy' }
    ],
    arrangement: [],
    arrangements: [
      { id: `${id}-a1`, name: 'Sunday', order: [`${id}-v1`, `${id}-c`, `${id}-c`] },
      { id: `${id}-a2`, name: 'Short', order: [`${id}-c`, 'missing-id'] }
    ]
  })

  it('saves a song with its sections, arrangements and look', () => {
    const saved = saveSong(db, newSong('t1', 'Teszt ének'))
    expect(saved.title).toBe('Teszt ének')
    expect(saved.sections.map((s) => s.label)).toEqual(['', 'Refrén'])
    expect(saved.arrangements.map((a) => a.name)).toEqual(['Sunday', 'Short'])
    expect(saved.arrangement).toEqual(['t1-v1', 't1-c', 't1-c'])
    // Unknown section ids are dropped from arrangements.
    expect(saved.arrangements[1].order).toEqual(['t1-c'])
    expect(saved.style.fontSize).toBe(120)
    expect(saved.tags).toEqual(['Karácsony'])
    expect(saved.tempo).toBe(90)
    // A song without a folder goes to the top folder, so it shows in the library.
    expect(saved.folderId).toBe(getLibrary(db).folders.find((f) => f.parentId === null)!.id)
  })

  it('replaces sections on a second save', () => {
    const song = getSong(db, 't1')!
    const saved = saveSong(db, { ...song, sections: song.sections.slice(0, 1), arrangements: [{ id: 'x', name: 'Only', order: ['t1-v1'] }] })
    expect(saved.sections).toHaveLength(1)
    expect(saved.arrangements).toEqual([{ id: 'x', name: 'Only', order: ['t1-v1'] }])
  })

  it('rejects unsafe look values', () => {
    const bad = newSong('t2', 'Bad')
    bad.style = {
      ...defaultSongStyle,
      fontSize: 9999,
      textColour: 'red; background: url(http://x)',
      background: { kind: 'image', file: '../../secret.png', dim: 5 }
    }
    const saved = saveSong(db, bad)
    expect(saved.style.fontSize).toBe(200)
    expect(saved.style.textColour).toBeNull()
    expect(saved.style.background).toBeNull()
  })

  it('searches lyrics without accents or chords', () => {
    const song = getLibrary(db).songs.find((s) => s.id === 't1')!
    expect(song.lyricsKey).toContain('aldott legy')
    expect(song.lyricsKey.startsWith('aldott legy')).toBe(true)
    expect(song.titleKey).toBe('teszt enek')
  })

  it('duplicates, moves and keeps songs when a folder is deleted', () => {
    const copy = duplicateSong(db, 't1')!
    expect(copy.title).toBe('Teszt ének (copy)')
    expect(copy.sections[0].id).not.toBe('t1-v1')
    expect(copy.arrangement).toEqual([copy.sections[0].id])
    const folder = createFolder(db, 'Karácsony', null)
    moveSong(db, copy.id, folder.id)
    deleteFolder(db, folder.id)
    const moved = getSong(db, copy.id)!
    expect(moved.folderId).toBe(folder.parentId)
    expect(getLibrary(db).folders.some((f) => f.id === folder.id)).toBe(false)
  })

  it('imports many songs at once', () => {
    const ids = saveSongs(db, [newSong('i1', 'One'), newSong('i2', 'Two')])
    expect(ids).toEqual(['i1', 'i2'])
    expect(getSong(db, 'i2')!.sections).toHaveLength(2)
  })
})
