import type { SectionType } from './types'

interface SectionStyle {
  name: string
  /** Short code for jump shortcuts and chips: V, C, B. */
  short: string
  colour: string
}

/**
 * Section colours, based on the Okabe-Ito colour-blind-safe palette and tuned
 * for a dark background. Used by the slide grid, the editor and the stage screen.
 */
export const SECTION_STYLES: Record<SectionType, SectionStyle> = {
  intro: { name: 'Intro', short: 'I', colour: '#8FA3B8' },
  verse: { name: 'Verse', short: 'V', colour: '#56B4E9' },
  prechorus: { name: 'Pre-Chorus', short: 'P', colour: '#E3CF57' },
  chorus: { name: 'Chorus', short: 'C', colour: '#2BB88F' },
  bridge: { name: 'Bridge', short: 'B', colour: '#CC79A7' },
  tag: { name: 'Tag', short: 'T', colour: '#E69F00' },
  interlude: { name: 'Interlude', short: 'Il', colour: '#9C8FD6' },
  instrumental: { name: 'Instrumental', short: 'In', colour: '#7C8C9E' },
  outro: { name: 'Outro', short: 'O', colour: '#A6B0BA' },
  ending: { name: 'Ending', short: 'E', colour: '#D88C6A' }
}

export function sectionLabel(type: SectionType, number: number | null): string {
  const name = SECTION_STYLES[type].name
  return number ? `${name} ${number}` : name
}

export function sectionColour(type: SectionType | null): string {
  return type ? SECTION_STYLES[type].colour : '#7C8C9E'
}
