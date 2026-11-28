import { describe, expect, it } from 'vitest'
import { backgroundCss, buildSongSlides, buildTextSlides, resolveSlideStyle, splitSection } from '@shared/slides'
import { defaultSongStyle, type Song } from '@shared/types'

const song: Song = {
  id: 's1',
  folderId: null,
  title: 'Csendes reggel',
  authors: 'Demo',
  copyright: '',
  ccliNumber: '',
  defaultKey: 'D',
  language: 'hu',
  sections: [
    { id: 'v1', type: 'verse', number: 1, label: '', body: 'one\ntwo\nthree\nfour' },
    { id: 'c', type: 'chorus', number: null, label: '', body: 'a\nb\n\nc\nd' }
  ],
  tempo: null,
  tags: [],
  style: { ...defaultSongStyle },
  arrangement: ['v1', 'c', 'c'],
  arrangements: [
    { id: 'a1', name: 'Default', order: ['v1', 'c', 'c'] },
    { id: 'a2', name: 'Short', order: ['c'] }
  ]
}

describe('splitSection', () => {
  it('splits on blank lines', () => {
    expect(splitSection('a\nb\n\nc', 4)).toEqual([['a', 'b'], ['c']])
  })

  it('splits long paragraphs evenly', () => {
    expect(splitSection('1\n2\n3\n4\n5\n6', 4)).toEqual([
      ['1', '2', '3'],
      ['4', '5', '6']
    ])
  })

  it('accepts Windows line endings', () => {
    expect(splitSection('a\r\nb\r\n\r\nc', 4)).toEqual([['a', 'b'], ['c']])
  })
})

describe('buildSongSlides', () => {
  it('follows the arrangement and labels each slide', () => {
    const slides = buildSongSlides(song)
    expect(slides.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Chorus', 'Chorus', 'Chorus'])
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length)
    expect(slides[0].footer).toContain('Csendes reggel')
  })

  it('falls back to written order without an arrangement', () => {
    const slides = buildSongSlides({ ...song, arrangement: [] })
    expect(slides.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Chorus'])
  })
})

describe('song look and arrangements', () => {
  it('uses another arrangement when asked', () => {
    expect(buildSongSlides(song, { arrangementId: 'a2' }).map((s) => s.label)).toEqual(['Chorus', 'Chorus'])
  })

  it('uses custom section names', () => {
    const named = { ...song, sections: song.sections.map((s) => (s.id === 'c' ? { ...s, label: 'Refren' } : s)) }
    expect(buildSongSlides(named)[1].label).toBe('Refren')
  })

  it('honours lines per slide and carries the look onto every slide', () => {
    const styled: Song = {
      ...song,
      style: { ...defaultSongStyle, linesPerSlide: 2, fontSize: 120, background: { kind: 'colour', colour: '#112233' } }
    }
    const slides = buildSongSlides(styled)
    expect(slides[0].lines).toEqual(['one', 'two'])
    expect(slides[0].style).toEqual({ fontSize: 120, background: { kind: 'colour', colour: '#112233' } })
  })

  it('leaves the default look out of the slide', () => {
    expect(buildSongSlides(song)[0].style).toBeUndefined()
    expect(resolveSlideStyle({ ...defaultSongStyle, background: { kind: 'image', file: 'a.jpg', dim: 0.4 } })?.background).toEqual({
      kind: 'image',
      file: 'a.jpg',
      dim: 0.4
    })
    expect(backgroundCss({ kind: 'image', file: 'a.jpg', dim: 0.4 })).toContain('media://library/a.jpg')
  })
})

describe('buildTextSlides', () => {
  it('ignores empty text', () => {
    expect(buildTextSlides('  \n ')).toEqual([])
  })
})
