/** Chord names: recognising, transposing and suggesting them. */

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 }

/** Keys usually written with flats. */
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm'])

const ROOT = /^([A-H])(#|b|♯|♭|is|es|s)?/

/** A chord token as written in chord sheets: G, F#m7, Bbmaj7, Dsus4, C/E, Hm (German H), N.C. */
const CHORD_TOKEN =
  /^\(?([A-H](#|b|♯|♭)?(m(?!aj)|min|mi|-)?(maj|M|Δ)?(dim|°|aug|\+|ø)?\d{0,2}(sus\d?|add\d{1,2}|[#b+-]\d{1,2}|\(?[#b]?\d{1,2}\)?|maj\d?|no\d)*(\/[A-H](#|b|♯|♭)?)?|N\.?C\.?)\)?$/

export function isChord(token: string): boolean {
  return CHORD_TOKEN.test(token)
}

/** A line of a chord sheet that holds only chords (and bar lines or repeat marks). */
export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return false
  let chords = 0
  for (const token of tokens) {
    if (/^(\||\|\||\/|-|–|\.+|x\d+|\d+x|\(x?\d+x?\)|:?\|\|?:?)$/i.test(token)) continue
    if (!isChord(token)) return false
    chords++
  }
  return chords > 0
}

/**
 * Merge a chord line written above a lyric line into inline chords:
 * "G      C" over "Amazing grace" becomes "[G]Amazing [C]grace".
 */
export function mergeChordLine(chordLine: string, lyric: string): string {
  const placed: { at: number; chord: string }[] = []
  for (const match of chordLine.matchAll(/\S+/g)) {
    if (isChord(match[0])) placed.push({ at: match.index ?? 0, chord: match[0].replace(/^\(|\)$/g, '') })
  }
  let out = lyric
  for (const { at, chord } of placed.reverse()) {
    if (at > out.length) out = out.padEnd(at, ' ')
    out = `${out.slice(0, at)}[${chord}]${out.slice(at)}`
  }
  return out.trimEnd()
}

/** A chord line with nothing under it, as inline chords: "[G] [C] [D]". */
export function chordLineToInline(chordLine: string): string {
  return chordLine
    .trim()
    .split(/\s+/)
    .map((token) => (isChord(token) ? `[${token.replace(/^\(|\)$/g, '')}]` : token))
    .join(' ')
}

function noteIndex(name: string, german: boolean): number | null {
  const match = ROOT.exec(name)
  if (!match) return null
  let value = NATURAL[match[1]]
  if (german && match[1] === 'B' && !match[2]) value = 10
  const accidental = match[2]
  if (accidental === '#' || accidental === '♯' || accidental === 'is') value += 1
  if (accidental === 'b' || accidental === '♭' || accidental === 'es' || accidental === 's') value -= 1
  return (value + 12) % 12
}

function noteName(index: number, flats: boolean, german: boolean): string {
  const name = (flats ? FLATS : SHARPS)[(index + 12) % 12]
  if (!german) return name
  if (name === 'B') return 'H'
  if (name === 'Bb' || name === 'A#') return 'B'
  return name
}

function transposeNote(note: string, semitones: number, flats: boolean, german: boolean): { name: string; rest: string } | null {
  const match = ROOT.exec(note)
  if (!match) return null
  const index = noteIndex(note, german)
  if (index === null) return null
  return { name: noteName(index + semitones, flats, german), rest: note.slice(match[0].length) }
}

export interface TransposeOptions {
  /** Write the result with flats (Bb) instead of sharps (A#). */
  flats?: boolean
  /** German/Hungarian names, where H is B natural and B is B flat. */
  german?: boolean
}

export function transposeChord(chord: string, semitones: number, options: TransposeOptions = {}): string {
  const { flats = false, german = false } = options
  const [main, bass] = chord.split('/')
  const root = transposeNote(main, semitones, flats, german)
  if (!root) return chord
  let out = root.name + root.rest
  if (bass !== undefined) {
    const b = transposeNote(bass, semitones, flats, german)
    out += '/' + (b ? b.name + b.rest : bass)
  }
  return out
}

/** Whether the song uses German note names (an H chord appears). */
export function usesGermanNames(text: string): boolean {
  return /\[H(m|7|maj|sus|dim|\/|\])/.test(text)
}

/** Should a song in this key be written with flats? */
export function prefersFlats(key: string): boolean {
  return FLAT_KEYS.has(key.replace('♭', 'b'))
}

/** Transpose every inline [chord] in a lyric body. */
export function transposeText(text: string, semitones: number, options: TransposeOptions = {}): string {
  if (semitones % 12 === 0) return text
  return text.replace(/\[([^\]\n]+)\]/g, (_m, chord: string) => `[${transposeChord(chord.trim(), semitones, options)}]`)
}

export function transposeKey(key: string, semitones: number, german = false): string {
  if (!key) return key
  const flat = transposeChord(key, semitones, { flats: true, german })
  return prefersFlats(flat) ? flat : transposeChord(key, semitones, { german })
}

/** Semitones from one key to another, -5..6, so the shortest way round is used. */
export function semitonesBetween(from: string, to: string): number {
  const a = noteIndex(from, false)
  const b = noteIndex(to, false)
  if (a === null || b === null) return 0
  let d = (b - a + 12) % 12
  if (d > 6) d -= 12
  return d
}

/** The chords that usually appear in a key, for one-click chord entry. */
export function chordsInKey(key: string, german = false): string[] {
  const root = noteIndex(key || 'C', german)
  if (root === null) return []
  const minor = /m$/.test(key) && !/maj$/.test(key)
  const flats = prefersFlats(key)
  const name = (offset: number, quality: string): string => noteName(root + offset, flats, german) + quality
  return minor
    ? [name(0, 'm'), name(3, ''), name(5, 'm'), name(7, ''), name(8, ''), name(10, ''), name(7, 'm')]
    : [name(0, ''), name(2, 'm'), name(4, 'm'), name(5, ''), name(7, ''), name(9, 'm'), name(7, '7')]
}

export const ALL_KEYS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B', 'Cm', 'C#m', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm']
