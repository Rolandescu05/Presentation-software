import { create } from 'zustand'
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
  type Song
} from '@shared/types'

export type Mode = 'present' | 'songs' | 'bible' | 'slides' | 'settings'

/** The item whose slides are on the grid or on the outputs. */
interface Item {
  id: string
  title: string
  slides: Slide[]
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

  setMode(mode: Mode): void
  init(): Promise<void>
  selectSong(id: string): Promise<void>
  preview(index: number): void
  goLive(index: number, item?: Item): void
  sendPreviewLive(): void
  step(delta: 1 | -1): void
  sendText(text: string): void
  patch(patch: LivePatch): void
  toggle(layer: 'black' | 'logo' | 'textCleared'): void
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

  setMode: (mode) => set({ mode }),

  async init() {
    // React StrictMode runs effects twice in development; listen only once.
    if (initialised) return
    initialised = true
    const api = window.api
    api.onLiveChanged((live) => {
      if (live.revision >= get().live.revision) set({ live })
    })
    api.onDisplaysChanged((displays, outputStatus) => set({ displays, outputStatus }))
    const [library, live, displays, outputConfig, outputStatus] = await Promise.all([
      api.getLibrary(),
      api.getLive(),
      api.listDisplays(),
      api.getOutputConfig(),
      api.getOutputStatus()
    ])
    set({ library, live, displays, outputConfig, outputStatus })
    const first = library.songs[0]
    if (first) await get().selectSong(first.id)
  },

  async selectSong(id) {
    const song = await window.api.getSong(id)
    if (!song) return
    set({ song, selected: { id: song.id, title: song.title, slides: buildSongSlides(song) }, previewIndex: null })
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
      black: false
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
    get().patch({ slide: null, nextSlide: null, itemTitle: '', textCleared: false, logo: false, black: false })
  },

  async setOutputConfig(config) {
    set({ outputConfig: config })
    const outputStatus = await window.api.setOutputConfig(config)
    const displays = await window.api.listDisplays()
    set({ outputStatus, displays })
  }
}))
