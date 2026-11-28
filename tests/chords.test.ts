import { describe, expect, it } from 'vitest'
import { copyChordsByWords, joinChords, placeChords } from '@shared/chordpro'
import {
  chordsInKey,
  isChord,
  isChordLine,
  mergeChordLine,
  transposeChord,
  transposeKey,
  transposeText
} from '@shared/chords'

describe('chord names', () => {
  it('recognises common chords and rejects words', () => {
    for (const c of ['G', 'Em', 'F#m7', 'Bbmaj7', 'Dsus4', 'C/E', 'Am7b5', 'Gadd9', 'Hm', 'A2', 'N.C.']) expect(isChord(c)).toBe(true)
    for (const w of ['Amazing', 'Be', 'Dad', 'Isten', 'Am I']) expect(isChord(w)).toBe(false)
  })

  it('spots lines that hold only chords', () => {
    expect(isChordLine('G       C    G')).toBe(true)
    expect(isChordLine('| Em  D/F# | G  x2')).toBe(true)
    expect(isChordLine('Amazing grace how sweet')).toBe(false)
    expect(isChordLine('A mighty fortress')).toBe(false)
  })

  it('moves chords from the line above into the lyric', () => {
    expect(mergeChordLine('G          C       G', 'Amazing grace how sweet the sound')).toBe('[G]Amazing gra[C]ce how s[G]weet the sound')
    expect(mergeChordLine('D        G', 'Csendes')).toBe('[D]Csendes  [G]')
  })
})

describe('transposing', () => {
  it('moves roots and bass notes', () => {
    expect(transposeChord('G', 2)).toBe('A')
    expect(transposeChord('F#m7', 1)).toBe('Gm7')
    expect(transposeChord('C/E', 2)).toBe('D/F#')
    expect(transposeChord('A', 1, { flats: true })).toBe('Bb')
  })

  it('keeps German note names (H and B)', () => {
    expect(transposeChord('H', 1, { german: true })).toBe('C')
    expect(transposeChord('A', 2, { german: true })).toBe('H')
    expect(transposeChord('C', -2, { german: true, flats: true })).toBe('B')
  })

  it('transposes lyrics and keys', () => {
    expect(transposeText('[G]Áldott [D/F#]légy', 2)).toBe('[A]Áldott [E/G#]légy')
    expect(transposeKey('G', -2)).toBe('F')
    expect(transposeKey('C', 3)).toBe('Eb')
    expect(transposeKey('Am', 1)).toBe('Bbm')
  })

  it('suggests the chords of a key', () => {
    expect(chordsInKey('G')).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'D7'])
    expect(chordsInKey('Dm')).toEqual(['Dm', 'F', 'Gm', 'A', 'Bb', 'C', 'Am'])
  })
})

describe('placing chords', () => {
  it('splits and rejoins a line without changes', () => {
    const line = 'A[G]mazing grace, how [C]sweet the [G]sound'
    const placed = placeChords(line)
    expect(placed.text).toBe('Amazing grace, how sweet the sound')
    expect(placed.chords.get(1)).toBe('G')
    expect(joinChords(placed)).toBe(line)
  })

  it('can place a chord after the last word', () => {
    const placed = placeChords('Csendes reggel')
    placed.chords.set(16, 'D')
    expect(joinChords(placed)).toBe('Csendes reggel  [D]')
  })

  it('copies chords from one verse to the next, word by word', () => {
    const verse1 = '[D]Csendes reggel, [G]fény ragyog,\n[D]Hálát adva [A]itt vagyok.'
    const verse2 = 'Hosszú úton, völgyön át\nHallom halk és hű szavát.'
    expect(copyChordsByWords(verse1, verse2)).toBe('[D]Hosszú úton, [G]völgyön át\n[D]Hallom halk [A]és hű szavát.')
  })
})
