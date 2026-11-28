import { buildSections } from './formats/build'
import { linesToBlocks } from './formats/plaintext'
import { sectionLabel } from './sections'
import type { SongSection } from './types'

/**
 * The whole song as one editable text, for typing or pasting fast:
 *
 *   [Verse 1]
 *   [G]Amazing grace, how [C]sweet the [G]sound
 *
 *   [Chorus]
 *   ...
 */
export function sectionsToText(sections: SongSection[]): string {
  return sections
    .map((s) => `[${s.label || sectionLabel(s.type, s.number)}]\n${s.body.replace(/\r\n?/g, '\n').trim()}`)
    .join('\n\n\n')
}

/**
 * Read the text back into sections. Sections keep their ids when their heading
 * matches one that existed before, so arrangements stay intact.
 */
export function textToSections(text: string, previous: SongSection[], newId: () => string): SongSection[] {
  const { sections } = buildSections(linesToBlocks(text.replace(/\r\n?/g, '\n').split('\n'), { anyBracketed: true }))
  const pool = [...previous]
  return sections.map((s) => {
    // A custom name identifies a section by itself, and it keeps its type.
    const index = pool.findIndex((p) =>
      s.label ? p.label === s.label : !p.label && p.type === s.type && p.number === s.number
    )
    if (index < 0) return { id: newId(), type: s.type, number: s.number, label: s.label, body: s.body }
    const old = pool.splice(index, 1)[0]
    return s.label
      ? { id: old.id, type: old.type, number: old.number, label: s.label, body: s.body }
      : { id: old.id, type: s.type, number: s.number, label: '', body: s.body }
  })
}
