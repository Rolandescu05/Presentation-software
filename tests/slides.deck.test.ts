import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  blankDeck,
  buildDeckSlides,
  cleanDeck,
  deckFiles,
  folderPath,
  formatTrackTime,
  newImageElement,
  newTextElement,
  searchSlideLibrary,
  type SlideLibrary,
  type TextElement
} from '../src/shared/deck'
import { openDatabase } from '../src/main/db/database'
import {
  addAudio,
  createSlideFolder,
  deleteSlideFolder,
  deleteSlideItem,
  duplicateDeck,
  getDeck,
  getSlideLibrary,
  moveSlideFolder,
  moveSlideItem,
  saveDeck,
  setAudioDuration,
  slidesUseFile
} from '../src/main/slides/database'
import { readPptx } from '../src/main/slides/pptx'

describe('deck model', () => {
  it('cleans decks from untrusted input', () => {
    const deck = cleanDeck({
      name: '  Monthly verse ',
      slides: [
        {
          elements: [
            { kind: 'text', text: 'Hi', size: 9999, colour: 'red', x: 10, y: 20, w: 100, h: 50 },
            { kind: 'image', file: '../../etc/passwd', x: 0, y: 0, w: 10, h: 10 },
            { kind: 'script', x: 0 }
          ],
          background: { kind: 'colour', colour: '#123456' }
        },
        'nonsense'
      ]
    })
    expect(deck.name).toBe('Monthly verse')
    expect(deck.slides).toHaveLength(1)
    const [text] = deck.slides[0].elements as TextElement[]
    expect(deck.slides[0].elements).toHaveLength(1)
    expect(text.size).toBe(400)
    expect(text.colour).toBe('#ffffff')
    expect(deck.slides[0].background).toEqual({ kind: 'colour', colour: '#123456' })
  })

  it('builds slides with the words for the stage screen', () => {
    const deck = blankDeck('Prayer', null)
    deck.slides[0].elements = [
      newTextElement({ text: 'Second\nline', y: 600 }),
      newTextElement({ text: 'Title', y: 100 }),
      newImageElement('abc123.png')
    ]
    const [slide] = buildDeckSlides(deck)
    expect(slide.lines).toEqual(['Title', 'Second', 'line'])
    expect(slide.canvas?.elements).toHaveLength(3)
    expect(slide.id).toBe(`deck:${deck.id}:${deck.slides[0].id}`)
    expect(deckFiles(deck)).toEqual(['abc123.png'])
  })

  it('formats track times', () => {
    expect(formatTrackTime(187.6)).toBe('3:07')
    expect(formatTrackTime(3725)).toBe('1:02:05')
    expect(formatTrackTime(Number.NaN)).toBe('0:00')
  })
})

describe('slides library search', () => {
  const library: SlideLibrary = {
    folders: [
      { id: 'f1', parentId: null, name: 'Imádság' },
      { id: 'f2', parentId: 'f1', name: 'Monthly verse' }
    ],
    items: [
      { id: 'a', folderId: 'f2', kind: 'deck', name: 'December verse', slideCount: 1, duration: 0, cover: null, updatedAt: '' },
      { id: 'b', folderId: null, kind: 'audio', name: 'Lumină playback', slideCount: 0, duration: 200, cover: null, updatedAt: '' }
    ]
  }

  it('finds folders by name, ignoring accents', () => {
    const result = searchSlideLibrary(library, 'imadsag')
    expect(result.folders.map((f) => f.id)).toEqual(['f1'])
    expect(result.items).toEqual([])
  })

  it('finds files by name', () => {
    expect(searchSlideLibrary(library, 'lumina').items.map((i) => i.id)).toEqual(['b'])
    expect(searchSlideLibrary(library, 'verse').folders.map((f) => f.id)).toEqual(['f2'])
    expect(searchSlideLibrary(library, 'verse').items.map((i) => i.id)).toEqual(['a'])
  })

  it('names the folder path', () => {
    expect(folderPath(library.folders, 'f2')).toBe('Imádság / Monthly verse')
    expect(folderPath(library.folders, null)).toBe('')
  })
})

describe('slides database', () => {
  const db = openDatabase(':memory:')

  it('starts with an empty library: no example folders', () => {
    expect(getSlideLibrary(db)).toEqual({ folders: [], items: [] })
  })

  it('creates folders, decks and audio, and moves them', () => {
    const prayer = createSlideFolder(db, 'Prayer', null)
    const inner = createSlideFolder(db, 'Monthly verse', prayer.id)
    const deck = saveDeck(db, { ...blankDeck('December', inner.id) })
    const track = addAudio(db, 'Playback', 'abcdef.mp3', prayer.id)
    setAudioDuration(db, track.id, 183.24)

    let library = getSlideLibrary(db)
    expect(library.folders.map((f) => f.name)).toEqual(['Monthly verse', 'Prayer'])
    expect(library.items.find((i) => i.id === deck.id)).toMatchObject({ kind: 'deck', slideCount: 1, folderId: inner.id })
    expect(library.items.find((i) => i.id === track.id)).toMatchObject({ kind: 'audio', duration: 183.2 })

    // A folder cannot go inside its own subfolder.
    moveSlideFolder(db, prayer.id, inner.id)
    expect(getSlideLibrary(db).folders.find((f) => f.id === prayer.id)?.parentId).toBeNull()

    moveSlideItem(db, deck.id, null)
    expect(getDeck(db, deck.id)?.folderId).toBeNull()

    // Deleting a folder keeps what was inside.
    deleteSlideFolder(db, prayer.id)
    library = getSlideLibrary(db)
    expect(library.folders.map((f) => f.name)).toEqual(['Monthly verse'])
    expect(library.folders[0].parentId).toBeNull()
    expect(library.items.find((i) => i.id === track.id)?.folderId).toBeNull()
  })

  it('saves, duplicates and deletes decks', () => {
    const deck = blankDeck('Announcements', null)
    deck.slides[0].elements.push(newImageElement('0123456789abcdef.png'))
    const saved = saveDeck(db, deck)
    expect(getDeck(db, saved.id)?.slides[0].elements).toHaveLength(2)
    expect(slidesUseFile(db, '0123456789abcdef.png')).toBe(true)
    const copy = duplicateDeck(db, saved.id)!
    expect(copy.name).toBe('Announcements (copy)')
    expect(deleteSlideItem(db, saved.id)).toEqual(['0123456789abcdef.png'])
    expect(slidesUseFile(db, '0123456789abcdef.png')).toBe(true)
    deleteSlideItem(db, copy.id)
    expect(slidesUseFile(db, '0123456789abcdef.png')).toBe(false)
  })
})

describe('PowerPoint import', () => {
  const bytes = new Uint8Array(readFileSync(join(__dirname, 'fixtures', 'sample.pptx')))
  const stored: string[] = []
  const result = readPptx(bytes, (name) => {
    stored.push(name)
    return `stored${stored.length}.png`
  })

  it('reads every visible slide', () => {
    expect(result.slides).toHaveLength(2)
    expect(result.warnings.join(' ')).toMatch(/1 hidden slide/)
    expect(result.warnings.join(' ')).toMatch(/Tables/)
  })

  it('keeps the title and subtitle with Romanian and Hungarian letters', () => {
    const texts = result.slides[0].elements.filter((e): e is TextElement => e.kind === 'text')
    expect(texts.map((t) => t.text)).toEqual(['Havi ige', 'Încredeţi-vă în Domnul'])
    const title = texts[0]
    expect(title.align).toBe('center')
    // 44pt title on a 13.33in slide is about 88px on the 1920 canvas.
    expect(title.size).toBeGreaterThan(80)
    expect(title.size).toBeLessThan(95)
  })

  it('reads text boxes, pictures and backgrounds where they were', () => {
    const slide = result.slides[1]
    expect(slide.background).toEqual({ kind: 'colour', colour: '#102040' })
    const text = slide.elements.find((e): e is TextElement => e.kind === 'text')!
    expect(text).toMatchObject({ text: 'Prayer time', bold: true, colour: '#ffd080', font: 'Georgia', align: 'center' })
    expect(text.size).toBe(Math.round(54 * 12700 * (1920 / 12192000)))
    const picture = slide.elements.find((e) => e.kind === 'image')!
    // 9in from the left of a 13.33in slide.
    expect(picture.x).toBe(Math.round(9 * 914400 * (1920 / 12192000)))
    expect(stored).toEqual(['image1.png'])
  })

  it('rejects files that are not presentations', () => {
    expect(() => readPptx(new Uint8Array([1, 2, 3]), () => null)).toThrow(/not a PowerPoint/)
  })
})
