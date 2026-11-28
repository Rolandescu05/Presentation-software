import { describe, expect, it } from 'vitest'
import { parseChordLine, stripChords } from '@shared/chordpro'

describe('stripChords', () => {
  it('removes chords and keeps Hungarian and Romanian letters', () => {
    expect(stripChords('[G]Áldott légy, [D]Uram, örökké')).toBe('Áldott légy, Uram, örökké')
    expect(stripChords('[A]Hűséged sosem [Bm]múlik el, ő')).toBe('Hűséged sosem múlik el, ő')
    expect(stripChords('[F]Mâna Ta mă ține [C]acum, și-a')).toBe('Mâna Ta mă ține acum, și-a')
  })

  it('handles chords in the middle of a word', () => {
    expect(stripChords('A[G]mazing grace')).toBe('Amazing grace')
  })

  it('collapses the double space left by a chord between words', () => {
    expect(stripChords('sweet [C] the sound')).toBe('sweet the sound')
  })
})

describe('parseChordLine', () => {
  it('pairs each chord with the text after it', () => {
    expect(parseChordLine('A[G]mazing [C]grace')).toEqual([
      { chord: '', text: 'A' },
      { chord: 'G', text: 'mazing ' },
      { chord: 'C', text: 'grace' }
    ])
  })

  it('returns one plain segment for a line without chords', () => {
    expect(parseChordLine('Ești credincios')).toEqual([{ chord: '', text: 'Ești credincios' }])
  })

  it('keeps a trailing chord with no text', () => {
    expect(parseChordLine('end [G]')).toEqual([
      { chord: '', text: 'end ' },
      { chord: 'G', text: '' }
    ])
  })
})
