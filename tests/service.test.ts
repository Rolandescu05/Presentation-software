import { describe, expect, it } from 'vitest'
import { getLibrary, getSong, openDatabase } from '../src/main/db/database'
import {
  deleteService,
  exportServiceFile,
  getService,
  importServiceFile,
  listServices,
  saveService
} from '../src/main/db/services'
import {
  cleanService,
  insertItems,
  moveItem,
  neighbourWithSlides,
  nextSunday,
  parseServiceFile,
  type ServiceItem
} from '../src/shared/service'

const scriptureSlide = {
  id: 'bible:John:3016:0',
  sectionType: null,
  label: '3:16',
  lines: ['For God so loved the world'],
  footer: '',
  scripture: {
    layout: 'columns',
    columns: [
      {
        abbrev: 'KJV',
        language: 'en',
        reference: 'John 3:16',
        verses: [{ chapter: 3, verse: 16, text: 'For God so loved the world' }]
      }
    ]
  }
}

describe('service helpers', () => {
  it('keeps slides and audio from the Slides library', () => {
    const { items } = cleanService({
      items: [
        { id: 'a', kind: 'deck', deckId: 'deck-1', title: 'Monthly verse' },
        { id: 'b', kind: 'audio', trackId: 'track-1', title: '' },
        { id: 'c', kind: 'deck', title: 'No deck id' }
      ]
    })
    expect(items).toEqual([
      { id: 'a', kind: 'deck', deckId: 'deck-1', title: 'Monthly verse', note: '' },
      { id: 'b', kind: 'audio', trackId: 'track-1', title: 'Audio', note: '' }
    ])
  })

  it('steps past audio, which has no slides', () => {
    const items = [{ kind: 'song' }, { kind: 'audio' }, { kind: 'deck' }] as ServiceItem[]
    expect(neighbourWithSlides(items, 0, 1)).toBe(2)
  })

  it('moves an item before the given index', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'a', 'c', 'd'])
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c', 'd'], 1, 4)).toEqual(['a', 'c', 'd', 'b'])
    // Dropping an item on its own place changes nothing.
    const same = ['a', 'b', 'c']
    expect(moveItem(same, 1, 1)).toBe(same)
    expect(moveItem(same, 1, 2)).toBe(same)
  })

  it('inserts at a position or at the end', () => {
    expect(insertItems(['a', 'c'], 1, ['b'])).toEqual(['a', 'b', 'c'])
    expect(insertItems(['a'], null, ['b', 'c'])).toEqual(['a', 'b', 'c'])
    expect(insertItems(['a'], 99, ['b'])).toEqual(['a', 'b'])
  })

  it('skips headings when finding the next item', () => {
    const items = [
      { id: '1', kind: 'song' },
      { id: '2', kind: 'heading' },
      { id: '3', kind: 'text' }
    ] as ServiceItem[]
    expect(neighbourWithSlides(items, 0, 1)).toBe(2)
    expect(neighbourWithSlides(items, 2, -1)).toBe(0)
    expect(neighbourWithSlides(items, 2, 1)).toBeNull()
    expect(neighbourWithSlides(items, -1, 1)).toBe(0)
  })

  it('finds the coming Sunday', () => {
    expect(nextSunday(new Date(2026, 10, 28))).toBe('2026-11-29') // Saturday
    expect(nextSunday(new Date(2026, 10, 29))).toBe('2026-11-29') // Sunday itself
    expect(nextSunday(new Date(2026, 11, 28))).toBe('2027-01-03') // over the new year
  })

  it('cleans items from a file and drops unknown or broken ones', () => {
    const clean = cleanService({
      name: '  ',
      date: 'next week',
      items: [
        { id: 'a', kind: 'song', songId: 's1', title: 'Song', arrangementId: null },
        { id: 'a', kind: 'heading', title: 'Sermon' },
        { kind: 'song' },
        { kind: 'video', title: 'x' },
        { kind: 'scripture', title: 'John 3:16', slides: [{ ...scriptureSlide, style: { background: 'url(evil)' } }] },
        { kind: 'text', title: 'News', text: 'One\r\n\r\nTwo' },
        'nonsense'
      ]
    })
    expect(clean.name).toBe('Service')
    expect(clean.date).toBe('')
    expect(clean.items.map((i) => i.kind)).toEqual(['song', 'heading', 'scripture', 'text'])
    // Duplicate ids are renamed, so drag and drop stays unambiguous.
    expect(new Set(clean.items.map((i) => i.id)).size).toBe(4)
    const scripture = clean.items[2]
    expect(scripture.kind === 'scripture' && scripture.slides[0].style).toBeUndefined()
    expect(scripture.kind === 'scripture' && scripture.slides[0].scripture?.columns[0].verses[0].verse).toBe(16)
    const text = clean.items[3]
    expect(text.kind === 'text' && text.text).toBe('One\n\nTwo')
  })

  it('rejects files that are not services', () => {
    expect(parseServiceFile('not json').ok).toBe(false)
    expect(parseServiceFile('{"format":"other"}').ok).toBe(false)
    const newer = parseServiceFile('{"format":"vespers-service","version":9}')
    expect(newer.ok === false && newer.error).toMatch(/newer version/)
  })
})

describe('services in the database', () => {
  it('saves, lists, updates and deletes services', () => {
    const db = openDatabase(':memory:')
    expect(listServices(db)).toEqual([])
    const saved = saveService(db, {
      name: 'Sunday morning',
      date: '2026-11-29',
      items: [{ id: 'h', kind: 'heading', title: 'Worship', note: '' }]
    })
    expect(saved.items).toHaveLength(1)
    expect(listServices(db)).toEqual([expect.objectContaining({ id: saved.id, name: 'Sunday morning', itemCount: 1 })])

    saveService(db, { ...saved, name: 'Sunday evening', items: [] })
    expect(getService(db, saved.id)).toMatchObject({ name: 'Sunday evening', items: [] })

    deleteService(db, saved.id)
    expect(getService(db, saved.id)).toBeNull()
  })

  it('carries a service and its songs to another computer', () => {
    const here = openDatabase(':memory:')
    const song = getLibrary(here).songs[0]
    const service = saveService(here, {
      name: 'Easter',
      date: '2027-03-28',
      items: [
        { id: 'i1', kind: 'song', songId: song.id, title: song.title, arrangementId: null, note: 'Two verses only' },
        { id: 'i2', kind: 'scripture', title: 'John 3:16 · KJV', slides: [scriptureSlide] as never, note: '' }
      ]
    })
    const file = exportServiceFile(here, service.id)!
    expect(JSON.parse(file.text).songs).toHaveLength(1)

    // The other computer has its own library; remove the song there to see it come back.
    const there = openDatabase(':memory:')
    there.prepare('DELETE FROM songs WHERE id = ?').run(song.id)
    const result = importServiceFile(there, file.text)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.addedSongs).toBe(1)
    expect(result.service.id).not.toBe(service.id)
    expect(result.service.items.map((i) => i.kind)).toEqual(['song', 'scripture'])
    expect(getSong(there, song.id)?.title).toBe(song.title)

    // Opening it again keeps the library's own copy of the song.
    const again = importServiceFile(there, file.text)
    expect(again.ok && again.addedSongs).toBe(0)
    expect(listServices(there)).toHaveLength(2)
  })
})
