import { describe, expect, it } from 'vitest'
import {
  applyStyleToFolder,
  deleteTheme,
  getLibrary,
  getSong,
  getSongUses,
  listThemes,
  openDatabase,
  recordSongUse,
  saveTheme
} from '../src/main/db/database'
import { agoShort, agoText, lastUsedText, sortByUse } from '../src/shared/usage'
import { defaultSongStyle } from '../src/shared/types'

describe('last used wording', () => {
  const now = new Date(2026, 10, 28, 20, 0)
  const at = (days: number): string => new Date(2026, 10, 28 - days, 10, 0).toISOString()

  it('counts calendar days', () => {
    expect(agoText(at(0), now)).toBe('today')
    expect(agoText(at(1), now)).toBe('yesterday')
    expect(agoText(at(6), now)).toBe('6 days ago')
    expect(agoText(at(21), now)).toBe('3 weeks ago')
    expect(agoText(at(95), now)).toBe('3 months ago')
    expect(agoText(at(800), now)).toBe('2 years ago')
    expect(agoShort(at(21), now)).toBe('3w')
    expect(lastUsedText(null, now)).toBe('Never used')
    expect(lastUsedText(at(7), now)).toBe('Last used 7 days ago')
  })

  it('sorts by use, never-used songs last or first', () => {
    const songs = [
      { t: 'a', lastUsed: null },
      { t: 'b', lastUsed: at(30) },
      { t: 'c', lastUsed: at(2) },
      { t: 'd', lastUsed: null }
    ]
    expect(sortByUse(songs, 'recent').map((s) => s.t)).toEqual(['c', 'b', 'a', 'd'])
    expect(sortByUse(songs, 'longest').map((s) => s.t)).toEqual(['a', 'd', 'b', 'c'])
  })
})

describe('song usage and themes in the database', () => {
  const db = openDatabase(':memory:')
  const songId = getLibrary(db).songs[0].id

  it('records a use once per few hours', () => {
    const t = new Date('2026-11-22T09:00:00Z')
    expect(recordSongUse(db, songId, null, t)).toBe(true)
    expect(recordSongUse(db, songId, null, new Date('2026-11-22T10:30:00Z'))).toBe(false)
    expect(recordSongUse(db, songId, 'svc', new Date('2026-11-29T09:00:00Z'))).toBe(true)
    expect(recordSongUse(db, 'no-such-song', null, t)).toBe(false)
    expect(getSongUses(db, songId)).toEqual(['2026-11-29T09:00:00.000Z', '2026-11-22T09:00:00.000Z'])
    const lib = getLibrary(db).songs.find((s) => s.id === songId)!
    expect(lib.lastUsed).toBe('2026-11-29T09:00:00.000Z')
    expect(getLibrary(db).songs.find((s) => s.id !== songId)!.lastUsed).toBeNull()
  })

  it('saves, renames and deletes themes with clean styles', () => {
    const style = { ...defaultSongStyle, fontSize: 9999, background: { kind: 'colour' as const, colour: '#112233' } }
    const [theme] = saveTheme(db, { id: 'th1', name: '  Christmas ', style })
    expect(theme).toMatchObject({ id: 'th1', name: 'Christmas' })
    expect(theme.style.fontSize).toBe(200)
    saveTheme(db, { id: 'th2', name: 'Easter', style: defaultSongStyle })
    expect(saveTheme(db, { ...theme, name: 'Advent' }).map((t) => t.name)).toEqual(['Advent', 'Easter'])
    expect(deleteTheme(db, 'th1').map((t) => t.id)).toEqual(['th2'])
    expect(listThemes(db)).toHaveLength(1)
  })

  it('applies a look to every song in a folder tree', () => {
    const lib = getLibrary(db)
    const root = lib.folders.find((f) => f.parentId === null)!
    const changed = applyStyleToFolder(db, root.id, { ...defaultSongStyle, uppercase: true })
    expect(changed).toBe(lib.songs.length)
    expect(getSong(db, songId)!.style.uppercase).toBe(true)
  })
})
