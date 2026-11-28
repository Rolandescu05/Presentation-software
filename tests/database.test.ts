import { describe, expect, it } from 'vitest'
import { getLibrary, getSetting, getSong, openDatabase, setSetting } from '../src/main/db/database'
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
})
