import { cleanBackground, isMediaFile } from './look'
import { queryWords, searchKey } from './search'
import type { Slide, SongBackground } from './types'

/**
 * Custom slides: decks the operator makes or imports from PowerPoint, and
 * audio files (backing tracks). Both live in the Slides library, in folders
 * the operator creates.
 *
 * Every position and size is in pixels on the 1920x1080 canvas, so a slide
 * looks the same on a thumbnail, in the editor and on the TVs.
 */

export const CANVAS_W = 1920
export const CANVAS_H = 1080

interface ElementBase {
  id: string
  x: number
  y: number
  w: number
  h: number
  /** Degrees, clockwise. */
  rotation: number
  /** 0..1. */
  opacity: number
}

export type TextAlign = 'left' | 'center' | 'right'
export type TextVAlign = 'top' | 'middle' | 'bottom'

/** A text box. An empty text box with a fill is a plain coloured box. */
export interface TextElement extends ElementBase {
  kind: 'text'
  text: string
  font: string
  /** Largest font size in canvas pixels. With autoFit the text shrinks to fit the box. */
  size: number
  colour: string
  bold: boolean
  italic: boolean
  underline: boolean
  uppercase: boolean
  align: TextAlign
  valign: TextVAlign
  lineHeight: number
  /** A soft shadow behind the letters, for text on pictures. */
  shadow: boolean
  /** Colour behind the text box, or null for none. */
  fill: string | null
  /** 0..1, how solid the fill is. */
  fillOpacity: number
  /** Rounded corners of the fill, in canvas pixels. */
  radius: number
  autoFit: boolean
}

export type ImageFit = 'contain' | 'cover' | 'fill'

export interface ImageElement extends ElementBase {
  kind: 'image'
  /** File name in the media folder. */
  file: string
  fit: ImageFit
  radius: number
}

export type SlideElement = TextElement | ImageElement

export interface DeckSlide {
  id: string
  /** Null follows the background picked in Present (or the theme). */
  background: SongBackground | null
  /** Bottom first. */
  elements: SlideElement[]
  /** Private notes for the operator. */
  notes: string
}

export type DeckSource = 'created' | 'pptx' | 'pptx-pictures'

export interface Deck {
  id: string
  folderId: string | null
  name: string
  source: DeckSource
  slides: DeckSlide[]
  updatedAt: string
}

/** An audio file in the library, e.g. a backing track (playback) for a song. */
export interface AudioTrack {
  id: string
  folderId: string | null
  name: string
  /** File name in the media folder. */
  file: string
  /** Seconds; 0 until the player has measured it. */
  duration: number
  updatedAt: string
}

export interface SlideFolder {
  id: string
  parentId: string | null
  name: string
}

/** One row of the Slides library. */
export interface SlideLibraryItem {
  id: string
  folderId: string | null
  kind: 'deck' | 'audio'
  name: string
  /** Slides in a deck. */
  slideCount: number
  /** Seconds, for audio. */
  duration: number
  /** First slide of a deck, for the thumbnail. */
  cover: DeckSlide | null
  updatedAt: string
}

export interface SlideLibrary {
  folders: SlideFolder[]
  items: SlideLibraryItem[]
}

/** Fonts offered in the editor. The first two ship with the app; the rest come with Windows. */
export const SLIDE_FONTS: { id: string; label: string; css: string }[] = [
  { id: 'Noto Sans', label: 'Noto Sans', css: "'Noto Sans Variable', 'Noto Sans', 'Segoe UI', sans-serif" },
  { id: 'Source Serif', label: 'Source Serif', css: "'Source Serif 4 Variable', Georgia, serif" },
  { id: 'Arial', label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { id: 'Calibri', label: 'Calibri', css: "Calibri, Carlito, 'Segoe UI', sans-serif" },
  { id: 'Segoe UI', label: 'Segoe UI', css: "'Segoe UI', 'Noto Sans Variable', sans-serif" },
  { id: 'Verdana', label: 'Verdana', css: 'Verdana, Geneva, sans-serif' },
  { id: 'Georgia', label: 'Georgia', css: 'Georgia, serif' },
  { id: 'Times New Roman', label: 'Times New Roman', css: "'Times New Roman', Times, serif" },
  { id: 'Cambria', label: 'Cambria', css: 'Cambria, Caladea, Georgia, serif' },
  { id: 'Impact', label: 'Impact', css: "Impact, 'Arial Black', sans-serif" },
  { id: 'Comic Sans MS', label: 'Comic Sans MS', css: "'Comic Sans MS', cursive" }
]

/** CSS font-family for a font name. Fonts not in the list (from PowerPoint) are tried by name. */
export function fontCss(font: string): string {
  const known = SLIDE_FONTS.find((f) => f.id === font)
  if (known) return known.css
  const safe = font.replace(/["'\\;{}<>]/g, '').trim()
  return safe ? `'${safe}', 'Noto Sans Variable', sans-serif` : SLIDE_FONTS[0].css
}

const newId = (): string => globalThis.crypto.randomUUID()

export function newTextElement(patch: Partial<TextElement> = {}): TextElement {
  return {
    id: newId(),
    kind: 'text',
    x: 160,
    y: 390,
    w: 1600,
    h: 300,
    rotation: 0,
    opacity: 1,
    text: 'Double-click to edit',
    font: 'Noto Sans',
    size: 96,
    colour: '#ffffff',
    bold: true,
    italic: false,
    underline: false,
    uppercase: false,
    align: 'center',
    valign: 'middle',
    lineHeight: 1.2,
    shadow: false,
    fill: null,
    fillOpacity: 1,
    radius: 0,
    autoFit: true,
    ...patch
  }
}

export function newImageElement(file: string, size?: { width: number; height: number }): ImageElement {
  // Fit the picture inside the canvas, keeping its shape; a full-screen picture fills it.
  let w = CANVAS_W
  let h = CANVAS_H
  if (size && size.width > 0 && size.height > 0) {
    const scale = Math.min(CANVAS_W / size.width, CANVAS_H / size.height, 1.0e9)
    w = Math.round(size.width * scale)
    h = Math.round(size.height * scale)
    // Small pictures are shown at their own size rather than blown up.
    if (size.width < CANVAS_W * 0.6 && size.height < CANVAS_H * 0.6) {
      w = size.width
      h = size.height
    }
  }
  return {
    id: newId(),
    kind: 'image',
    file,
    x: Math.round((CANVAS_W - w) / 2),
    y: Math.round((CANVAS_H - h) / 2),
    w,
    h,
    rotation: 0,
    opacity: 1,
    fit: 'contain',
    radius: 0
  }
}

export function newDeckSlide(patch: Partial<DeckSlide> = {}): DeckSlide {
  return { id: newId(), background: null, elements: [], notes: '', ...patch }
}

/** A new slide with a title box, the usual starting point. */
export function titleSlide(): DeckSlide {
  return newDeckSlide({ elements: [newTextElement({ text: '' })] })
}

export function blankDeck(name: string, folderId: string | null): Deck {
  return { id: newId(), folderId, name: name.trim() || 'New slides', source: 'created', slides: [titleSlide()], updatedAt: '' }
}

/** A copy of a slide with new ids, for Duplicate and Paste. */
export function copySlide(slide: DeckSlide): DeckSlide {
  return { ...slide, id: newId(), elements: slide.elements.map((e) => ({ ...e, id: newId() })) }
}

// ---------------------------------------------------------------------------
// Checking decks that come over IPC or from a file.

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max)
const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback)
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback

const HEX = /^#[0-9a-f]{6}$/i
const colour = (v: unknown, fallback: string): string => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fallback)

export const MAX_DECK_SLIDES = 500
const MAX_ELEMENTS = 80

function cleanBase(e: Record<string, unknown>): ElementBase {
  return {
    id: str(e.id, 64) || newId(),
    x: Math.round(num(e.x, -CANVAS_W * 2, CANVAS_W * 3, 0)),
    y: Math.round(num(e.y, -CANVAS_H * 2, CANVAS_H * 3, 0)),
    w: Math.round(num(e.w, 4, CANVAS_W * 4, 400)),
    h: Math.round(num(e.h, 4, CANVAS_H * 4, 200)),
    rotation: num(e.rotation, -360, 360, 0),
    opacity: num(e.opacity, 0, 1, 1)
  }
}

export function cleanElement(input: unknown): SlideElement | null {
  if (!isObject(input)) return null
  const base = cleanBase(input)
  if (input.kind === 'image') {
    const file = input.file
    if (!isMediaFile(file)) return null
    return { ...base, kind: 'image', file, fit: pick(input.fit, ['contain', 'cover', 'fill'] as const, 'contain'), radius: num(input.radius, 0, 540, 0) }
  }
  if (input.kind === 'text') {
    return {
      ...base,
      kind: 'text',
      text: str(input.text, 5000).replace(/\r\n?/g, '\n'),
      font: str(input.font, 60) || 'Noto Sans',
      size: Math.round(num(input.size, 8, 400, 96)),
      colour: colour(input.colour, '#ffffff'),
      bold: bool(input.bold),
      italic: bool(input.italic),
      underline: bool(input.underline),
      uppercase: bool(input.uppercase),
      align: pick(input.align, ['left', 'center', 'right'] as const, 'center'),
      valign: pick(input.valign, ['top', 'middle', 'bottom'] as const, 'middle'),
      lineHeight: num(input.lineHeight, 0.8, 3, 1.2),
      shadow: bool(input.shadow),
      fill: input.fill == null ? null : colour(input.fill, '#000000'),
      fillOpacity: num(input.fillOpacity, 0, 1, 1),
      radius: num(input.radius, 0, 540, 0),
      autoFit: bool(input.autoFit, true)
    }
  }
  return null
}

export function cleanDeckSlide(input: unknown): DeckSlide | null {
  if (!isObject(input)) return null
  return {
    id: str(input.id, 64) || newId(),
    background: cleanBackground(input.background),
    elements: (Array.isArray(input.elements) ? input.elements : [])
      .slice(0, MAX_ELEMENTS)
      .map(cleanElement)
      .filter((e): e is SlideElement => !!e),
    notes: str(input.notes, 5000)
  }
}

export function cleanDeck(input: unknown): Deck {
  const d = isObject(input) ? input : {}
  const slides = (Array.isArray(d.slides) ? d.slides : [])
    .slice(0, MAX_DECK_SLIDES)
    .map(cleanDeckSlide)
    .filter((s): s is DeckSlide => !!s)
  return {
    id: str(d.id, 64) || newId(),
    folderId: d.folderId ? str(d.folderId, 64) : null,
    name: str(d.name, 200).trim() || 'Slides',
    source: pick(d.source, ['created', 'pptx', 'pptx-pictures'] as const, 'created'),
    slides,
    updatedAt: str(d.updatedAt, 40)
  }
}

/** Every media file a deck shows, so files still in use are never deleted. */
export function deckFiles(deck: Pick<Deck, 'slides'>): string[] {
  const files = new Set<string>()
  for (const slide of deck.slides) {
    if (slide.background && 'file' in slide.background) files.add(slide.background.file)
    for (const e of slide.elements) if (e.kind === 'image') files.add(e.file)
  }
  return [...files]
}

// ---------------------------------------------------------------------------
// Showing a deck: its slides as ordinary slides for the grid and the outputs.

/** The words on a slide, top to bottom, for the stage screen and the slide label. */
export function slideTexts(slide: DeckSlide): string[] {
  return slide.elements
    .filter((e): e is TextElement => e.kind === 'text' && e.text.trim() !== '')
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .flatMap((e) => e.text.split('\n').map((l) => l.trim()).filter(Boolean))
}

export function buildDeckSlides(deck: Pick<Deck, 'id' | 'name' | 'slides'>): Slide[] {
  return deck.slides.map((slide, i) => {
    const lines = slideTexts(slide)
    return {
      id: `deck:${deck.id}:${slide.id}`,
      sectionType: null,
      label: `Slide ${i + 1}`,
      lines: lines.slice(0, 12),
      footer: '',
      canvas: { elements: slide.elements },
      ...(slide.background ? { style: { background: slide.background } } : {})
    }
  })
}

// ---------------------------------------------------------------------------
// Searching the library by folder name and file name.

export interface SlideSearchResult {
  /** Folders whose name matches, with everything inside them. */
  folders: SlideFolder[]
  /** Items whose own name matches, best first. */
  items: SlideLibraryItem[]
}

/** The folder names on the way to a folder, from the top: "Prayer / Monthly verse". */
export function folderPath(folders: SlideFolder[], id: string | null): string {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const names: string[] = []
  const seen = new Set<string>()
  let current = id ? byId.get(id) : undefined
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    names.unshift(current.name)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return names.join(' / ')
}

function score(key: string, words: string[]): number {
  const phrase = words.join(' ')
  if (key.startsWith(phrase)) return 3
  if (key.includes(phrase)) return 2
  if (words.every((w) => key.includes(w))) return 1
  return 0
}

/**
 * Finds folders and files by name, ignoring accents and case ("ima" finds
 * "Imádság"). A file also matches when the name of a folder it sits in does.
 */
export function searchSlideLibrary(library: SlideLibrary, query: string): SlideSearchResult {
  const words = queryWords(query)
  if (words.length === 0) return { folders: library.folders, items: library.items }
  const folders = library.folders
    .map((f, i) => ({ f, i, s: score(searchKey(f.name), words) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((r) => r.f)
  const items = library.items
    .map((item, i) => ({ item, i, s: score(searchKey(item.name), words) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((r) => r.item)
  return { folders, items }
}

/** "3:07". */
export function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
