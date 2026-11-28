import type { ReactNode } from 'react'
import { parseChordLine } from '@shared/chordpro'

/** A lyric line with chords drawn above the syllable they belong to. */
export function ChordLine({ line }: { line: string }): ReactNode {
  const segments = parseChordLine(line)
  const anyChord = segments.some((s) => s.chord)
  return (
    <div className={`chord-line ${anyChord ? 'has-chords' : ''}`}>
      {segments.map((segment, i) => (
        <span className="chord-seg" key={i}>
          <span className="chord">{segment.chord || ' '}</span>
          <span className="lyric">{segment.text.replace(/ /g, ' ') || ' '}</span>
        </span>
      ))}
    </div>
  )
}
