import type { ScriptureContent } from './bible/types'

/** Kinds of song sections. Each has its own colour (see sections.ts). */
export type SectionType =
  | 'intro'
  | 'verse'
  | 'prechorus'
  | 'chorus'
  | 'bridge'
  | 'tag'
  | 'interlude'
  | 'instrumental'
  | 'outro'
  | 'ending'

export interface SongSection {
  id: string
  type: SectionType
  /** Verse number, if any (Verse 1, Verse 2). */
  number: number | null
  /** Lyrics in ChordPro style: "[G]Amazing [C]grace". Blank lines split slides. */
  body: string
}

export interface Song {
  id: string
  folderId: string | null
  title: string
  authors: string
  copyright: string
  ccliNumber: string
  defaultKey: string
  /** ISO 639-1 code: hu, ro, en ... */
  language: string
  sections: SongSection[]
  /** Section ids in the order they are sung. Empty means "as written". */
  arrangement: string[]
}

export interface Folder {
  id: string
  parentId: string | null
  name: string
  sortOrder: number
}

export interface LibrarySong {
  id: string
  folderId: string | null
  title: string
  language: string
}

export interface Library {
  folders: Folder[]
  songs: LibrarySong[]
}

/** One slide, ready to render on any surface. */
export interface Slide {
  /** Stable within one item, e.g. "song-id:3". */
  id: string
  sectionType: SectionType | null
  /** "Verse 1", "Chorus". */
  label: string
  /** Lines with inline ChordPro chords. The audience output strips them. */
  lines: string[]
  /** Small line at the bottom of the audience screen (title, copyright). */
  footer: string
  /** Set on Bible slides: verses from one or more translations, drawn by the scripture layout. */
  scripture?: ScriptureContent
}

export type OutputRole = 'audience' | 'stage'

/** Where an output is shown. */
export type OutputTarget =
  | { kind: 'off' }
  /** A normal, resizable window. Handy for testing with a single monitor. */
  | { kind: 'window' }
  /** Frameless fullscreen on a monitor. The label helps find it again if Windows changes ids. */
  | { kind: 'display'; displayId: number; label: string }

export interface OutputConfig {
  audience: OutputTarget
  stage: OutputTarget
}

export interface DisplayInfo {
  id: number
  label: string
  isPrimary: boolean
  /** Where the operator window currently is. */
  hasOperator: boolean
  bounds: { x: number; y: number; width: number; height: number }
  /** Physical pixels, e.g. 1920x1080. */
  pixelSize: { width: number; height: number }
  scaleFactor: number
}

export interface OutputStatus {
  role: OutputRole
  /** True when a window for this output is open. */
  open: boolean
  /** Human readable: "Off", "Test window", "LG TV (1920x1080)", "Monitor not connected". */
  description: string
}

/** Everything the output windows need to draw. Owned by the main process. */
export interface LiveState {
  /** Title of the item on screen, e.g. the song title. */
  itemTitle: string
  slide: Slide | null
  nextSlide: Slide | null
  /** Text layer hidden with Clear (Esc) while the background stays. */
  textCleared: boolean
  /** Everything black. */
  black: boolean
  /** Logo / welcome screen instead of the slide. */
  logo: boolean
  /** Private message shown only on the stage output. */
  stageMessage: string
  /** Increments on every change so outputs can ignore stale updates. */
  revision: number
}

export const emptyLiveState: LiveState = {
  itemTitle: '',
  slide: null,
  nextSlide: null,
  textCleared: false,
  black: false,
  logo: false,
  stageMessage: '',
  revision: 0
}

/** The part of LiveState the operator may change. */
export type LivePatch = Partial<Omit<LiveState, 'revision'>>
