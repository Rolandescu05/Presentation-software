/**
 * Inline chords in ChordPro style: "[G]Amazing [C]grace".
 * A segment is a chord (may be empty) and the text sung from that chord on.
 */
export interface ChordSegment {
  chord: string
  text: string
}

const CHORD = /\[([^\]\n]*)\]/g

export function parseChordLine(line: string): ChordSegment[] {
  const segments: ChordSegment[] = []
  let chord = ''
  let last = 0
  for (const match of line.matchAll(CHORD)) {
    const index = match.index ?? 0
    const text = line.slice(last, index)
    if (chord || text) segments.push({ chord, text })
    chord = match[1].trim()
    last = index + match[0].length
  }
  const rest = line.slice(last)
  if (chord || rest || segments.length === 0) segments.push({ chord, text: rest })
  return segments
}

/** Lyrics only, as the audience sees them. Collapses spaces left by chords. */
export function stripChords(line: string): string {
  return line.replace(CHORD, '').replace(/ {2,}/g, ' ').trim()
}

export function hasChords(line: string): boolean {
  return /\[[^\]\n]*\]/.test(line)
}

/** A line split into plain lyric text and the chords placed at character positions. */
export interface PlacedChords {
  text: string
  /** Character index in text -> chord. */
  chords: Map<number, string>
}

export function placeChords(line: string): PlacedChords {
  const chords = new Map<number, string>()
  let text = ''
  let last = 0
  for (const match of line.matchAll(CHORD)) {
    text += line.slice(last, match.index)
    const chord = match[1].trim()
    if (chord) chords.set(text.length, chords.has(text.length) ? `${chords.get(text.length)} ${chord}` : chord)
    last = (match.index ?? 0) + match[0].length
  }
  text += line.slice(last)
  return { text, chords }
}

export function joinChords({ text, chords }: PlacedChords): string {
  const positions = [...chords.keys()].sort((a, b) => a - b)
  const padded = text.padEnd(Math.max(text.length, ...positions), ' ')
  let out = ''
  let last = 0
  for (const at of positions) {
    out += padded.slice(last, at) + `[${chords.get(at)}]`
    last = at
  }
  return out + padded.slice(last)
}

/** Start index of each word in a line of text. */
function wordStarts(text: string): number[] {
  return [...text.matchAll(/\S+/g)].map((m) => m.index ?? 0)
}

/**
 * Copy the chords of one section onto another with the same melody
 * (e.g. Verse 1 onto Verse 2): line by line, word by word.
 */
export function copyChordsByWords(sourceBody: string, targetBody: string): string {
  const source = sourceBody.split('\n').filter((l) => stripChords(l) !== '' || hasChords(l))
  let lineIndex = 0
  return targetBody
    .split('\n')
    .map((line) => {
      if (line.trim() === '') return line
      const from = source[lineIndex++]
      const target = placeChords(line)
      if (!from) return line
      const placed = placeChords(from)
      const sourceWords = wordStarts(placed.text)
      const targetWords = wordStarts(target.text)
      const chords = new Map<number, string>()
      for (const [at, chord] of placed.chords) {
        // Find the word the chord sits in, and its offset in that word.
        let w = sourceWords.findIndex((start, i) => at >= start && (i === sourceWords.length - 1 || at < sourceWords[i + 1]))
        if (w < 0) w = 0
        const offset = Math.max(0, at - (sourceWords[w] ?? 0))
        const base = targetWords[Math.min(w, targetWords.length - 1)] ?? 0
        const nextBase = targetWords[w + 1] ?? target.text.length
        const position = w >= targetWords.length ? target.text.length : Math.min(base + offset, Math.max(base, nextBase - 1))
        chords.set(position, chords.has(position) ? `${chords.get(position)} ${chord}` : chord)
      }
      return joinChords({ text: target.text, chords })
    })
    .join('\n')
}
