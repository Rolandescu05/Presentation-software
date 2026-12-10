import type { ScriptureContent } from './bible/types'
import type { SlideElement } from './deck'
import type { SongbookRef } from './songbooks'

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
  /** Custom name shown instead of "Verse 1", e.g. "Chorus (quiet)". Empty means automatic. */
  label: string
  /** Lyrics in ChordPro style: "[G]Amazing [C]grace". Blank lines split slides. */
  body: string
}

/** A named order of sections, e.g. "Sunday" or "Short". */
export interface Arrangement {
  id: string
  name: string
  /** Section ids in the order they are sung; a section may repeat. */
  order: string[]
}

/** Background behind a song's slides. */
export type SongBackground =
  | { kind: 'colour'; colour: string }
  | { kind: 'gradient'; from: string; to: string }
  /** An image copied into the library's media folder. dim is 0..0.8, a black veil for legibility. */
  | { kind: 'image'; file: string; dim: number }
  /** A looping, silent video from the media library. dim works as for images. */
  | { kind: 'video'; file: string; dim: number }

/** A picture or video in the media library (the backgrounds). */
export interface MediaItem {
  /** File name in the media folder, made from the content, e.g. "3f9a…c1.mp4". */
  file: string
  /** The name it had when it was added, without the extension. */
  name: string
  kind: 'image' | 'video'
  bytes: number
  addedAt: string
}

/** How a song looks on the audience screen. null means "use the default theme". */
export interface SongStyle {
  /** Largest text size on the 1920x1080 canvas. Text still shrinks to fit. */
  fontSize: number | null
  /** Most lines on one slide before a section is split. */
  linesPerSlide: number | null
  textColour: string | null
  uppercase: boolean
  background: SongBackground | null
}

/** A saved look that can be put on any song in one click. Applying copies it into the song. */
export interface SongTheme {
  id: string
  name: string
  style: SongStyle
}

export const defaultSongStyle: SongStyle = {
  fontSize: null,
  linesPerSlide: null,
  textColour: null,
  uppercase: false,
  background: null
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
  /** Beats per minute, for the band. */
  tempo: number | null
  tags: string[]
  style: SongStyle
  sections: SongSection[]
  /** Section ids in the order they are sung (the default arrangement). Empty means "as written". */
  arrangement: string[]
  /** Every saved arrangement. The first one is the default. */
  arrangements: Arrangement[]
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
  authors: string
  language: string
  ccliNumber: string
  /** Search forms (see search.ts) of the title, the authors and CCLI number, and the lyrics. */
  titleKey: string
  infoKey: string
  lyricsKey: string
  /** When the song was last shown live, as an ISO date and time in UTC. Null if never. */
  lastUsed: string | null
  /** How many times it has been shown live in the last 12 months. */
  usesThisYear: number
  /** Its numbers in printed songbooks, e.g. DN5 113. Empty for songs from no book. */
  refs: SongbookRef[]
  /** What to check against the printed book, from the conversion review. Empty when nothing. */
  reviewNote: string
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
  /** The song's own look, when it differs from the default theme. */
  style?: SlideStyle
  /** Set on custom slides: text boxes and pictures placed on the 1920x1080 canvas. */
  canvas?: { elements: SlideElement[] }
}

/** Resolved look of one slide, ready for CSS. */
export interface SlideStyle {
  fontSize?: number
  textColour?: string
  uppercase?: boolean
  /** The song's own background. It wins over the background picked in Present while the song is live. */
  background?: SongBackground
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
  /** The background picked in Present. Shown behind every slide that has no background of its own. null is the theme's. */
  background: SongBackground | null
  /** Background layer hidden (black behind the text), while the text stays. */
  backgroundCleared: boolean
  /** Private message shown only on the stage output. */
  stageMessage: string
  /** A countdown on the audience screen, e.g. before the service starts. */
  countdown: Countdown | null
  /** The sermon timer on the stage output. */
  stageTimer: StageTimer | null
  /** Logo, transitions and scripture look. Saved in the settings. */
  look: Look
  /** Increments on every change so outputs can ignore stale updates. */
  revision: number
}

export interface Countdown {
  /** When it reaches zero, in ms since 1970 (Date.now()). */
  endsAt: number
  /** Line above the numbers, e.g. "The service starts in". */
  title: string
}

export interface StageTimer {
  /** Date.now() when it was last started; null while paused. */
  runningSince: number | null
  /** Time counted before the last start. */
  elapsedMs: number
  /** Planned length. With one, the timer counts down and goes red when over. */
  limitMs: number | null
}

/** Elapsed time of a stage timer at `now`. */
export function timerElapsed(timer: StageTimer, now = Date.now()): number {
  return timer.elapsedMs + (timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince))
}

export interface LogoScreen {
  /** Big line, e.g. the church's name or "Welcome". */
  text: string
  /** Smaller line under it, e.g. "Bine ați venit · Isten hozott". */
  subtitle: string
  /** A picture from the media library, shown above the text. */
  image: string | null
  /** null uses the theme background. */
  background: SongBackground | null
}

export interface Look {
  logo: LogoScreen
  /** Cross-fade between slides, in ms. 0 cuts. */
  textFadeMs: number
  /** Cross-fade between backgrounds, in ms. */
  backgroundFadeMs: number
  /** Where Bible references sit on the slide. */
  scriptureReference: 'top' | 'bottom'
  /** One-click stage messages. */
  stagePresets: string[]
}

export const defaultLook: Look = {
  logo: { text: 'Welcome', subtitle: '', image: null, background: null },
  textFadeMs: 300,
  backgroundFadeMs: 800,
  scriptureReference: 'bottom',
  stagePresets: ['2 minutes', 'Repeat chorus', 'Last chorus', 'Wrap up', 'Louder please', 'Slow down']
}

export const emptyLiveState: LiveState = {
  itemTitle: '',
  slide: null,
  nextSlide: null,
  textCleared: false,
  black: false,
  logo: false,
  background: null,
  backgroundCleared: false,
  stageMessage: '',
  countdown: null,
  stageTimer: null,
  look: defaultLook,
  revision: 0
}

/** The part of LiveState the operator may change. */
export type LivePatch = Partial<Omit<LiveState, 'revision'>>
