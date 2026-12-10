import { create } from 'zustand'
import type { AudioTrack } from '@shared/deck'
import { buildSongSlides, buildTextSlides } from '@shared/slides'
import {
  emptyLiveState,
  type DisplayInfo,
  type Library,
  type LivePatch,
  type LiveState,
  type OutputConfig,
  type OutputStatus,
  type Slide,
  type Song,
  type SongStyle,
  type SongTheme
} from '@shared/types'

export type Mode = 'present' | 'songs' | 'bible' | 'slides' | 'settings'

export type EditorTab = 'lyrics' | 'chords' | 'arrangement' | 'appearance' | 'details'

/** The item whose slides are on the grid or on the outputs. */
export interface Item {
  id: string
  title: string
  slides: Slide[]
  /** Set when the item was opened from the service, so the panel can mark it. */
  serviceItemId?: string
  /** Set for custom slides from the Slides library. */
  deckId?: string
  /** Set for an audio track: it has no slides, the grid shows a player instead. */
  audio?: AudioTrack
}

/**
 * Set by the service store: the item before or after a service item, ready to
 * show. Lets the arrow keys carry on from one item of the service to the next.
 */
type ServiceNeighbour = (serviceItemId: string, delta: 1 | -1) => Promise<{ item: Item; song: Song | null; arrangementId: string | null } | null>
let serviceNeighbour: ServiceNeighbour | null = null
export function setServiceNeighbour(fn: ServiceNeighbour): void {
  serviceNeighbour = fn
}

interface State {
  mode: Mode
  library: Library | null
  song: Song | null
  /** The item shown in the slide grid. */
  selected: Item | null
  previewIndex: number | null
  /** The item that is live, which may differ from the one on the grid. */
  liveItem: Item | null
  liveIndex: number | null
  live: LiveState
  displays: DisplayInfo[]
  outputConfig: OutputConfig | null
  outputStatus: OutputStatus[]
  /** Arrangement used for the song on the grid; null means its default. */
  arrangementId: string | null
  /** A request for the Songs workspace to open a song (nonce makes repeats count). */
  editorRequest: { songId: string | null; folderId: string | null; tab: EditorTab; nonce: number } | null
  /** Import dialog: open with the folder to import into, and files dropped on the library. */
  importRequest: { folderId: string | null; files: File[]; paste: boolean } | null
  /** The "Import songbook" dialog is open. */
  songbookImportOpen: boolean
  /** "Copy look" from the song menu. */
  copiedStyle: SongStyle | null
  /** Saved looks for songs, in their order. */
  themes: SongTheme[]

  setMode(mode: Mode): void
  refreshLibrary(): Promise<void>
  openEditor(songId: string | null, tab?: EditorTab, folderId?: string | null): void
  openImport(options?: { folderId?: string | null; files?: File[]; paste?: boolean }): void
  closeImport(): void
  setSongbookImportOpen(open: boolean): void
  setArrangement(id: string | null): void
  /** After a save: refresh the library and any slides built from this song. */
  songSaved(song: Song): Promise<void>
  songDeleted(id: string): Promise<void>
  copyStyle(style: SongStyle): void
  setThemes(themes: SongTheme[]): void
  init(): Promise<void>
  selectSong(id: string): Promise<void>
  /** Put any item on the grid, e.g. from the service. */
  showItem(item: Item, song?: Song | null, arrangementId?: string | null): void
  preview(index: number): void
  goLive(index: number, item?: Item): void
  sendPreviewLive(): void
  step(delta: 1 | -1): void
  sendText(text: string): void
  patch(patch: LivePatch): void
  toggle(layer: 'black' | 'logo' | 'textCleared' | 'backgroundCleared'): void
  clearAll(): void
  setOutputConfig(config: OutputConfig): Promise<void>
}

let initialised = false

export const useApp = create<State>((set, get) => ({
  mode: 'present',
  library: null,
  song: null,
  selected: null,
  previewIndex: null,
  liveItem: null,
  liveIndex: null,
  live: emptyLiveState,
  displays: [],
  outputConfig: null,
  outputStatus: [],
  arrangementId: null,
  editorRequest: null,
  importRequest: null,
  songbookImportOpen: false,
  copiedStyle: null,
  themes: [],

  setMode: (mode) => set({ mode }),

  async refreshLibrary() {
    set({ library: await window.api.getLibrary() })
  },

  openEditor(songId, tab = 'lyrics', folderId = null) {
    set({ mode: 'songs', editorRequest: { songId, folderId, tab, nonce: Date.now() } })
  },

  openImport(options = {}) {
    set({ importRequest: { folderId: options.folderId ?? null, files: options.files ?? [], paste: options.paste ?? false } })
  },

  closeImport: () => set({ importRequest: null }),

  setSongbookImportOpen: (open) => set({ songbookImportOpen: open }),

  setArrangement(id) {
    const { song } = get()
    set({ arrangementId: id })
    const serviceItemId = get().selected?.serviceItemId
    if (song) set({ selected: { id: song.id, title: song.title, slides: buildSongSlides(song, { arrangementId: id }), serviceItemId }, previewIndex: null })
  },

  async songSaved(song) {
    await get().refreshLibrary()
    const { selected, liveItem, arrangementId } = get()
    if (selected?.id === song.id) {
      const keep = song.arrangements.some((a) => a.id === arrangementId) ? arrangementId : null
      set({
        song,
        arrangementId: keep,
        selected: { ...selected, title: song.title, slides: buildSongSlides(song, { arrangementId: keep }) }
      })
    }
    // The live song keeps its place; the next step uses the new slides.
    if (liveItem?.id === song.id) {
      const sameAsGrid = get().selected?.id === song.id && get().selected?.serviceItemId === liveItem.serviceItemId
      const slides = sameAsGrid ? get().selected!.slides : buildSongSlides(song)
      set({ liveItem: { ...liveItem, title: song.title, slides } })
    }
  },

  async songDeleted(id) {
    await get().refreshLibrary()
    if (get().selected?.id === id) set({ song: null, selected: null, previewIndex: null })
  },

  copyStyle: (style) => set({ copiedStyle: style }),

  setThemes: (themes) => set({ themes }),

  async init() {
    // React StrictMode runs effects twice in development; listen only once.
    if (initialised) return
    initialised = true
    const api = window.api
    api.onLiveChanged((live) => {
      if (live.revision >= get().live.revision) set({ live })
    })
    api.onDisplaysChanged((displays, outputStatus) => set({ displays, outputStatus }))
    const [library, live, displays, outputConfig, outputStatus, themes] = await Promise.all([
      api.getLibrary(),
      api.getLive(),
      api.listDisplays(),
      api.getOutputConfig(),
      api.getOutputStatus(),
      api.listThemes()
    ])
    set({ library, live, displays, outputConfig, outputStatus, themes })
  },

  async selectSong(id) {
    const song = await window.api.getSong(id)
    if (!song) return
    set({
      song,
      arrangementId: null,
      selected: { id: song.id, title: song.title, slides: buildSongSlides(song) },
      previewIndex: null
    })
  },

  showItem(item, song = null, arrangementId = null) {
    set({ selected: item, song: song ?? get().song, arrangementId: song ? arrangementId : get().arrangementId, previewIndex: item.slides.length ? 0 : null })
  },

  preview: (index) => set({ previewIndex: index }),

  goLive(index, item) {
    const target = item ?? get().selected
    const slide = target?.slides[index]
    if (!target || !slide) return
    set({ liveItem: target, liveIndex: index })
    get().patch({
      itemTitle: target.title,
      slide,
      nextSlide: target.slides[index + 1] ?? null,
      textCleared: false,
      logo: false,
      black: false,
      // A slide going live ends the countdown before the service.
      countdown: null
    })
  },

  sendPreviewLive() {
    const { previewIndex } = get()
    if (previewIndex !== null) get().goLive(previewIndex)
  },

  step(delta) {
    const { liveItem, liveIndex, selected } = get()
    if (liveItem && liveIndex !== null) {
      const next = liveIndex + delta
      if (next >= 0 && next < liveItem.slides.length) get().goLive(next, liveItem)
      else if (liveItem.serviceItemId && serviceNeighbour) {
        // Past the end of a service item: carry on with the next one, as the service runs.
        const from = liveItem.serviceItemId
        void serviceNeighbour(from, delta).then((found) => {
          if (!found || get().liveItem?.serviceItemId !== from) return
          get().showItem(found.item, found.song, found.arrangementId)
          get().goLive(delta === 1 ? 0 : found.item.slides.length - 1, found.item)
          set({ previewIndex: delta === 1 ? 0 : found.item.slides.length - 1 })
        })
      }
      return
    }
    // Nothing live yet: start the item on the grid from the preview or the top.
    if (selected && delta === 1) get().goLive(get().previewIndex ?? 0)
  },

  sendText(text) {
    const slides = buildTextSlides(text)
    if (slides.length === 0) return
    get().goLive(0, { id: `quick:${Date.now()}`, title: 'Quick text', slides })
  },

  patch(patch) {
    // Optimistic: show the change at once, then take the main process's answer.
    set({ live: { ...get().live, ...patch } })
    void window.api.patchLive(patch).then((live) => {
      if (live.revision >= get().live.revision) set({ live })
    })
  },

  toggle(layer) {
    get().patch({ [layer]: !get().live[layer] })
  },

  clearAll() {
    set({ liveItem: null, liveIndex: null })
    // Everything off: text, background, countdown, logo and black. The stage message and sermon timer stay.
    get().patch({
      slide: null,
      nextSlide: null,
      itemTitle: '',
      textCleared: false,
      logo: false,
      black: false,
      background: null,
      backgroundCleared: false,
      countdown: null
    })
  },

  async setOutputConfig(config) {
    set({ outputConfig: config })
    const outputStatus = await window.api.setOutputConfig(config)
    const displays = await window.api.listDisplays()
    set({ outputStatus, displays })
  }
}))
