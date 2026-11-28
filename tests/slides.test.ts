import { describe, expect, it } from 'vitest'
import { buildSongSlides, buildTextSlides, splitSection } from '@shared/slides'
import type { Song } from '@shared/types'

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
    { id: 'v1', type: 'verse', number: 1, body: 'one\ntwo\nthree\nfour' },
    { id: 'c', type: 'chorus', number: null, body: 'a\nb\n\nc\nd' }
  ],
  arrangement: ['v1', 'c', 'c']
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

describe('buildTextSlides', () => {
  it('ignores empty text', () => {
    expect(buildTextSlides('  \n ')).toEqual([])
  })
})
