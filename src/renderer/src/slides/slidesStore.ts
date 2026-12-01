import { create } from 'zustand'
import {
  blankDeck,
  buildDeckSlides,
  copySlide,
  newDeckSlide,
  newImageElement,
  newTextElement,
  titleSlide,
  type AudioTrack,
  type Deck,
  type DeckSlide,
  type SlideElement,
  type SlideLibrary
} from '@shared/deck'
import type { PptxMode } from '@shared/deck-ipc'
import { mediaUrl } from '@shared/slides'
import type { SongBackground } from '@shared/types'
import { useAudio } from '../audio/audioStore'
import { confirmDialog, promptDialog, toast } from '../components/Dialogs'
import { useApp, type Item } from '../store'

type SaveStatus = 'saved' | 'saving' | 'error'

/** Something open in the Slides workspace. */
export type Opened = { kind: 'deck'; deck: Deck } | { kind: 'audio'; track: AudioTrack } | null

interface SlidesState {
  library: SlideLibrary | null
  /** The deck being edited. Changes save themselves. */
  deck: Deck | null
  /** The audio track open in the player view. */
  track: AudioTrack | null
  /** Library row that is open, deck or audio. */
  openId: string | null
  /** The folder new things go into: the one last clicked or opened. */
  currentFolder: string | null
  /** Folders folded shut in the library. */
  collapsed: Record<string, boolean>
  slideIndex: number
  /** Selected text boxes and pictures on the current slide. */
  selection: string[]
  /** The text box being typed in. */
  editingId: string | null
  past: Deck[]
  future: Deck[]
  status: SaveStatus
  /** PowerPoint files waiting for the operator to choose how to import them. */
  pendingImport: { paths: string[]; folderId: string | null; powerPoint: boolean } | null
  busy: string | null

  load(): Promise<void>
  refresh(): Promise<void>
  open(id: string): Promise<void>
  close(): Promise<void>
  setCurrentFolder(id: string | null): void
  /** Fold a folder open or shut. */
  setCollapsed(id: string, collapsed: boolean): void
  /** Unfold a folder and the folders around it, so what is inside can be seen. */
  reveal(folderId: string | null): void
  newDeck(folderId?: string | null): Promise<void>
  newFolder(parentId?: string | null): Promise<void>
  importFiles(paths?: string[], folderId?: string | null): Promise<void>
  finishImport(mode: PptxMode | null): Promise<void>
  renameItem(id: string): Promise<void>
  removeItem(id: string): Promise<void>
  duplicateItem(id: string): Promise<void>
  moveItem(id: string, folderId: string | null): Promise<void>
  renameFolder(id: string): Promise<void>
  removeFolder(id: string): Promise<void>
  moveFolder(id: string, parentId: string | null): Promise<void>

  /** Change the open deck. Changes with the same key in a quick run are one undo step. */
  edit(fn: (deck: Deck) => Deck, key?: string): void
  rename(name: string): void
  selectSlide(index: number): void
  addSlide(after?: number, slide?: DeckSlide): void
  duplicateSlide(index: number): void
  removeSlide(index: number): void
  moveSlide(from: number, to: number): void
  select(ids: string[]): void
  setEditing(id: string | null): void
  addText(patch?: Partial<import('@shared/deck').TextElement>): void
  addImages(files: string[]): Promise<void>
  updateElements(ids: string[], patch: Partial<SlideElement>, key?: string): void
  removeSelected(): void
  duplicateSelected(): void
  copySelected(): void
  paste(): void
  arrange(where: 'front' | 'back' | 'forward' | 'backward'): void
  setBackground(background: SongBackground | null, allSlides?: boolean): void
  setNotes(notes: string): void
  undo(): void
  redo(): void
  flush(): Promise<void>
}

const MAX_UNDO = 100
const MERGE_MS = 1500
let lastKey = ''
let lastAt = 0
let saveTimer: ReturnType<typeof setTimeout> | undefined
let saving: Promise<void> = Promise.resolve()
let clipboard: SlideElement[] = []

/** The deck as an item for Present and the service. */
export function deckItem(deck: Deck, serviceItemId?: string): Item {
  return { id: `deck:${deck.id}`, title: deck.name, slides: buildDeckSlides(deck), deckId: deck.id, serviceItemId }
}

/** Natural size of a stored picture, so it goes on the slide in its own shape. */
function imageSize(file: string): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve(undefined)
    img.src = mediaUrl(file)
  })
}

async function measureTracks(ids: string[]): Promise<void> {
  for (const id of ids) {
    const track = await window.slides.getAudio(id)
    if (!track) continue
    const seconds = await new Promise<number>((resolve) => {
      const probe = new Audio()
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? probe.duration : 0)
      probe.onerror = () => resolve(0)
      probe.src = mediaUrl(track.file)
    })
    if (seconds > 0) await window.slides.setAudioDuration(id, seconds)
  }
}

const clampIndex = (deck: Deck | null, i: number): number => Math.max(0, Math.min(i, (deck?.slides.length ?? 1) - 1))

export const useSlides = create<SlidesState>((set, get) => {
  const scheduleSave = (): void => {
    set({ status: 'saving' })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().flush(), 500)
  }

  /** The slide being edited, changed by fn. */
  const editSlide = (fn: (slide: DeckSlide) => DeckSlide, key?: string): void => {
    const index = get().slideIndex
    get().edit((d) => ({ ...d, slides: d.slides.map((s, i) => (i === index ? fn(s) : s)) }), key)
  }

  /** Present shows the deck with the new slides next time it steps; nothing jumps on the screens. */
  const deckSaved = (deck: Deck): void => {
    const app = useApp.getState()
    const slides = buildDeckSlides(deck)
    if (app.selected?.deckId === deck.id) useApp.setState({ selected: { ...app.selected, title: deck.name, slides } })
    if (app.liveItem?.deckId === deck.id) useApp.setState({ liveItem: { ...app.liveItem, title: deck.name, slides } })
  }

  return {
    library: null,
    deck: null,
    track: null,
    openId: null,
    currentFolder: null,
    collapsed: {},
    slideIndex: 0,
    selection: [],
    editingId: null,
    past: [],
    future: [],
    status: 'saved',
    pendingImport: null,
    busy: null,

    async load() {
      if (!get().library) await get().refresh()
    },

    async refresh() {
      set({ library: await window.slides.library() })
    },

    async open(id) {
      if (get().openId === id) return
      await get().flush()
      const item = get().library?.items.find((i) => i.id === id)
      if (item?.kind === 'audio' || !item) {
        const track = await window.slides.getAudio(id)
        if (track) {
          set({ openId: id, deck: null, track, past: [], future: [], selection: [], editingId: null, currentFolder: track.folderId })
          get().reveal(track.folderId)
          // Ready to play straight away, unless something else is playing.
          if (!useAudio.getState().playing) useAudio.getState().load(track)
          return
        }
      }
      const deck = await window.slides.getDeck(id)
      if (!deck) {
        toast('That item is no longer in the library')
        await get().refresh()
        return
      }
      lastKey = ''
      set({ openId: id, deck, track: null, slideIndex: 0, selection: [], editingId: null, past: [], future: [], status: 'saved', currentFolder: deck.folderId })
      get().reveal(deck.folderId)
    },

    async close() {
      await get().flush()
      set({ openId: null, deck: null, track: null, selection: [], editingId: null, past: [], future: [] })
    },

    setCurrentFolder: (id) => set({ currentFolder: id }),

    setCollapsed: (id, collapsed) => set({ collapsed: { ...get().collapsed, [id]: collapsed } }),

    reveal(folderId) {
      const folders = get().library?.folders ?? []
      const collapsed = { ...get().collapsed }
      const seen = new Set<string>()
      let id = folderId
      while (id && !seen.has(id)) {
        seen.add(id)
        delete collapsed[id]
        id = folders.find((f) => f.id === id)?.parentId ?? null
      }
      set({ collapsed })
    },

    async newDeck(folderId = get().currentFolder) {
      const name = await promptDialog({ title: 'New slides', label: 'Name, e.g. Monthly verse, December', confirmLabel: 'Create' })
      if (!name) return
      const deck = await window.slides.saveDeck(blankDeck(name, folderId))
      await get().refresh()
      await get().open(deck.id)
      set({ selection: deck.slides[0]?.elements.map((e) => e.id) ?? [], editingId: deck.slides[0]?.elements[0]?.id ?? null })
    },

    async newFolder(parentId = null) {
      const name = await promptDialog({
        title: parentId ? 'New folder inside' : 'New folder',
        label: 'Folder name, e.g. Monthly verse, Prayer, Bible reading',
        confirmLabel: 'Create folder'
      })
      if (!name) return
      const folder = await window.slides.createFolder(name, parentId)
      await get().refresh()
      set({ currentFolder: folder.id })
      get().reveal(folder.id)
    },

    async importFiles(paths, folderId = get().currentFolder) {
      const chosen = paths ?? (await window.slides.pickImport())
      if (chosen.length === 0) return
      const hasPptx = chosen.some((p) => /\.(pptx|ppsx)$/i.test(p))
      if (hasPptx) {
        // Ask how PowerPoint files should come in: editable, or exactly as they look.
        set({ pendingImport: { paths: chosen, folderId, powerPoint: await window.slides.powerPointAvailable() } })
        return
      }
      set({ pendingImport: { paths: chosen, folderId, powerPoint: false } })
      await get().finishImport('editable')
    },

    async finishImport(mode) {
      const pending = get().pendingImport
      set({ pendingImport: null })
      if (!pending || !mode) return
      set({ busy: pending.paths.length === 1 ? 'Importing…' : `Importing ${pending.paths.length} files…` })
      try {
        const result = await window.slides.importFiles(pending.paths, pending.folderId, mode)
        await get().refresh()
        get().reveal(pending.folderId)
        // Measure new audio, so the library shows how long each track is.
        const tracks = get().library?.items.filter((i) => i.kind === 'audio' && result.added.includes(i.id) && !i.duration) ?? []
        if (tracks.length) void measureTracks(tracks.map((t) => t.id)).then(() => get().refresh())
        if (result.added.length === 1) await get().open(result.added[0])
        const notes = [...result.errors, ...result.warnings]
        if (result.added.length > 0) toast(`Imported ${result.added.length} ${result.added.length === 1 ? 'file' : 'files'}`)
        if (notes.length) {
          await confirmDialog({
            title: result.added.length ? 'Imported, with notes' : 'Nothing was imported',
            body: notes.slice(0, 8).join('\n'),
            confirmLabel: 'OK'
          })
        }
      } finally {
        set({ busy: null })
      }
    },

    async renameItem(id) {
      const item = get().library?.items.find((i) => i.id === id)
      if (!item) return
      const name = await promptDialog({ title: 'Rename', label: 'Name', value: item.name, confirmLabel: 'Rename' })
      if (!name) return
      if (get().deck?.id === id) {
        get().rename(name)
        await get().flush()
      } else await window.slides.rename(id, name)
      if (get().track?.id === id) set({ track: { ...get().track!, name } })
      await get().refresh()
    },

    async removeItem(id) {
      const item = get().library?.items.find((i) => i.id === id)
      if (!item) return
      const answer = await confirmDialog({
        title: `Delete “${item.name}”?`,
        body: item.kind === 'deck' ? 'The slides are removed from the library. This cannot be undone.' : 'The audio file is removed from the library. This cannot be undone.',
        confirmLabel: 'Delete',
        danger: true
      })
      if (answer !== 'confirm') return
      if (get().openId === id) {
        clearTimeout(saveTimer)
        await saving
        set({ openId: null, deck: null, track: null, past: [], future: [], status: 'saved' })
      }
      useAudio.getState().unload(id)
      await window.slides.remove(id)
      await get().refresh()
      toast(`Deleted “${item.name}”`)
    },

    async duplicateItem(id) {
      await get().flush()
      const copy = await window.slides.duplicateDeck(id)
      await get().refresh()
      if (copy) await get().open(copy.id)
    },

    async moveItem(id, folderId) {
      await get().flush()
      await window.slides.move(id, folderId)
      if (get().deck?.id === id) set({ deck: { ...get().deck!, folderId } })
      await get().refresh()
      get().reveal(folderId)
    },

    async renameFolder(id) {
      const folder = get().library?.folders.find((f) => f.id === id)
      if (!folder) return
      const name = await promptDialog({ title: 'Rename folder', label: 'Folder name', value: folder.name, confirmLabel: 'Rename' })
      if (!name) return
      await window.slides.renameFolder(id, name)
      await get().refresh()
    },

    async removeFolder(id) {
      const library = get().library
      const folder = library?.folders.find((f) => f.id === id)
      if (!library || !folder) return
      const inside = library.items.filter((i) => i.folderId === id).length + library.folders.filter((f) => f.parentId === id).length
      const answer = await confirmDialog({
        title: `Delete the folder “${folder.name}”?`,
        body: inside ? 'What is inside it moves up one level, so nothing is lost.' : 'The folder is empty.',
        confirmLabel: 'Delete folder',
        danger: true
      })
      if (answer !== 'confirm') return
      await window.slides.deleteFolder(id)
      if (get().currentFolder === id) set({ currentFolder: folder.parentId })
      await get().refresh()
    },

    async moveFolder(id, parentId) {
      await window.slides.moveFolder(id, parentId)
      await get().refresh()
    },

    edit(fn, key = '') {
      const current = get().deck
      if (!current) return
      const next = fn(current)
      if (next === current) return
      const now = Date.now()
      const merge = key !== '' && key === lastKey && now - lastAt < MERGE_MS && get().past.length > 0
      lastKey = key
      lastAt = now
      set({
        deck: next,
        past: merge ? get().past : [...get().past.slice(-(MAX_UNDO - 1)), current],
        future: []
      })
      scheduleSave()
    },

    rename(name) {
      const clean = name.trim()
      if (clean) get().edit((d) => ({ ...d, name: clean }), 'name')
    },

    selectSlide(index) {
      set({ slideIndex: clampIndex(get().deck, index), selection: [], editingId: null })
    },

    addSlide(after = get().slideIndex, slide) {
      const added = slide ?? titleSlide()
      // A new slide keeps the background of the one it follows.
      const background = get().deck?.slides[after]?.background ?? null
      get().edit((d) => {
        const slides = [...d.slides]
        slides.splice(after + 1, 0, slide ? added : { ...added, background })
        return { ...d, slides }
      })
      set({ slideIndex: after + 1, selection: added.elements.map((e) => e.id), editingId: added.elements[0]?.id ?? null })
    },

    duplicateSlide(index) {
      const slide = get().deck?.slides[index]
      if (!slide) return
      const copy = copySlide(slide)
      get().edit((d) => {
        const slides = [...d.slides]
        slides.splice(index + 1, 0, copy)
        return { ...d, slides }
      })
      set({ slideIndex: index + 1, selection: [], editingId: null })
    },

    removeSlide(index) {
      const deck = get().deck
      if (!deck) return
      get().edit((d) => {
        const slides = d.slides.filter((_, i) => i !== index)
        // A deck always has at least one slide to work on.
        return { ...d, slides: slides.length ? slides : [newDeckSlide()] }
      })
      set({ slideIndex: clampIndex(get().deck, index > 0 ? index - 1 : 0), selection: [], editingId: null })
      toast('Slide deleted. Ctrl+Z brings it back.')
    },

    moveSlide(from, to) {
      const deck = get().deck
      if (!deck || from === to || to < 0 || to >= deck.slides.length) return
      get().edit((d) => {
        const slides = [...d.slides]
        const [s] = slides.splice(from, 1)
        slides.splice(to, 0, s)
        return { ...d, slides }
      })
      set({ slideIndex: to })
    },

    select: (ids) => set({ selection: ids, editingId: get().editingId && ids.includes(get().editingId!) ? get().editingId : null }),

    setEditing: (id) => set({ editingId: id, selection: id ? [id] : get().selection }),

    addText(patch = {}) {
      // Put a new text box where it does not cover the text already there: the middle, lower down, or near the top.
      const taken = get().deck?.slides[get().slideIndex]?.elements.filter((e) => e.kind === 'text' && (e.text.trim() || !e.fill)) ?? []
      const free = [440, 760, 120].find((y) => taken.every((e) => y + 200 <= e.y || y >= e.y + e.h)) ?? 440
      const el = newTextElement({ text: 'Text', size: 72, bold: false, y: free, h: 200, ...patch })
      editSlide((s) => ({ ...s, elements: [...s.elements, el] }))
      set({ selection: [el.id], editingId: el.id })
    },

    async addImages(files) {
      if (!get().deck || files.length === 0) return
      const added: SlideElement[] = []
      for (const [i, file] of files.entries()) {
        const el = newImageElement(file, await imageSize(file))
        // Several pictures at once are fanned out a little so each can be grabbed.
        added.push({ ...el, x: el.x + i * 40, y: el.y + i * 40 })
      }
      editSlide((s) => ({ ...s, elements: [...s.elements, ...added] }))
      set({ selection: added.map((e) => e.id), editingId: null })
    },

    updateElements(ids, patch, key) {
      if (ids.length === 0) return
      editSlide(
        (s) => ({ ...s, elements: s.elements.map((e) => (ids.includes(e.id) ? ({ ...e, ...patch, id: e.id, kind: e.kind } as SlideElement) : e)) }),
        key ?? `el:${ids.join(',')}:${Object.keys(patch).join(',')}`
      )
    },

    removeSelected() {
      const ids = get().selection
      if (ids.length === 0) return
      editSlide((s) => ({ ...s, elements: s.elements.filter((e) => !ids.includes(e.id)) }))
      set({ selection: [], editingId: null })
    },

    duplicateSelected() {
      const slide = get().deck?.slides[get().slideIndex]
      if (!slide) return
      const copies = slide.elements
        .filter((e) => get().selection.includes(e.id))
        .map((e) => ({ ...e, id: crypto.randomUUID(), x: e.x + 30, y: e.y + 30 }))
      if (copies.length === 0) return
      editSlide((s) => ({ ...s, elements: [...s.elements, ...copies] }))
      set({ selection: copies.map((e) => e.id), editingId: null })
    },

    copySelected() {
      const slide = get().deck?.slides[get().slideIndex]
      clipboard = slide?.elements.filter((e) => get().selection.includes(e.id)) ?? []
    },

    paste() {
      if (clipboard.length === 0 || !get().deck) return
      const slide = get().deck!.slides[get().slideIndex]
      // Pasting onto the same slide offsets the copy so it does not hide the original.
      const same = clipboard.every((c) => slide.elements.some((e) => e.id === c.id))
      const copies = clipboard.map((e) => ({ ...e, id: crypto.randomUUID(), x: e.x + (same ? 30 : 0), y: e.y + (same ? 30 : 0) }))
      editSlide((s) => ({ ...s, elements: [...s.elements, ...copies] }))
      set({ selection: copies.map((e) => e.id), editingId: null })
    },

    arrange(where) {
      const ids = get().selection
      if (ids.length === 0) return
      editSlide((s) => {
        const chosen = s.elements.filter((e) => ids.includes(e.id))
        const rest = s.elements.filter((e) => !ids.includes(e.id))
        if (where === 'front') return { ...s, elements: [...rest, ...chosen] }
        if (where === 'back') return { ...s, elements: [...chosen, ...rest] }
        const elements = [...s.elements]
        const order = where === 'forward' ? [...elements.keys()].reverse() : [...elements.keys()]
        for (const i of order) {
          if (!ids.includes(elements[i].id)) continue
          const j = where === 'forward' ? i + 1 : i - 1
          if (j < 0 || j >= elements.length || ids.includes(elements[j].id)) continue
          ;[elements[i], elements[j]] = [elements[j], elements[i]]
        }
        return { ...s, elements }
      })
    },

    setBackground(background, allSlides = false) {
      if (allSlides) get().edit((d) => ({ ...d, slides: d.slides.map((s) => ({ ...s, background })) }), 'bg-all')
      else editSlide((s) => ({ ...s, background }), 'bg')
    },

    setNotes(notes) {
      editSlide((s) => ({ ...s, notes }), 'notes')
    },

    undo() {
      const { past, future, deck } = get()
      const previous = past[past.length - 1]
      if (!previous || !deck) return
      lastKey = ''
      set({ deck: previous, past: past.slice(0, -1), future: [...future, deck], selection: [], editingId: null, slideIndex: clampIndex(previous, get().slideIndex) })
      scheduleSave()
    },

    redo() {
      const { past, future, deck } = get()
      const next = future[future.length - 1]
      if (!next || !deck) return
      lastKey = ''
      set({ deck: next, future: future.slice(0, -1), past: [...past, deck], selection: [], editingId: null, slideIndex: clampIndex(next, get().slideIndex) })
      scheduleSave()
    },

    async flush() {
      clearTimeout(saveTimer)
      const deck = get().deck
      if (!deck || get().status !== 'saving') return saving
      saving = saving
        .then(async () => {
          const saved = await window.slides.saveDeck(deck)
          if (get().deck === deck) set({ status: 'saved' })
          deckSaved(saved)
          // Names, slide counts and covers in the library.
          set({ library: await window.slides.library() })
        })
        .catch(() => set({ status: 'error' }))
      return saving
    }
  }
})

// Save before the window closes, so the last change is never lost.
window.addEventListener('beforeunload', () => void useSlides.getState().flush())
