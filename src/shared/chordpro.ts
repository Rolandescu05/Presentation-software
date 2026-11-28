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
