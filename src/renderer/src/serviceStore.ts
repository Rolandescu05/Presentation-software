import { create } from 'zustand'
import {
  insertItems,
  moveItem,
  neighbourWithSlides,
  nextSunday,
  type Service,
  type ServiceItem,
  type ServiceSummary,
  type SongItem
} from '@shared/service'
import { buildSongSlides, buildTextSlides } from '@shared/slides'
import type { Slide, Song } from '@shared/types'
import type { AudioTrack, Deck } from '@shared/deck'
import { useAudio } from './audio/audioStore'
import { confirmDialog, toast } from './components/Dialogs'
import { deckItem } from './slides/slidesStore'
import { setServiceNeighbour, useApp, type Item } from './store'
import { markUndoScope } from './undoScope'

type SaveStatus = 'saved' | 'saving' | 'error'

/** One step of undo history: the service as it was, and what the step did. */
interface Step {
  service: Service
  label: string
}

interface ServiceState {
  service: Service | null
  /** Saved services, newest first, for the Open menu. */
  list: ServiceSummary[]
  status: SaveStatus
  /** Undo history for the open service; cleared when another service is opened. */
  past: Step[]
  future: Step[]

  load(): Promise<void>
  refreshList(): Promise<void>
  /** Add items before `index`, or at the end. */
  add(items: ServiceItem[], index?: number | null): void
  move(from: number, to: number): void
  remove(id: string): void
  update(id: string, patch: Partial<ServiceItem>): void
  setInfo(info: { name?: string; date?: string }): void
  create(): Promise<void>
  open(id: string): Promise<void>
  removeService(): Promise<void>
  exportFile(): Promise<void>
  importFile(): Promise<void>
  /** Put an item's slides on the grid. */
  show(id: string): Promise<boolean>
  /** Show an item and send its first slide live. */
  goLive(id: string): Promise<void>
  /** Ctrl+Down / Ctrl+Up: show the next or previous item with slides. */
  showNeighbour(delta: 1 | -1): Promise<void>
  /** Write any pending change now. */
  flush(): Promise<void>
  undo(): void
  redo(): void
}

const newId = (): string => crypto.randomUUID()

function blankService(): Service {
  return { id: newId(), name: 'Sunday service', date: nextSunday(), items: [], updatedAt: '' }
}

export function songItem(song: { id: string; title: string }, arrangementId: string | null = null): SongItem {
  return { id: newId(), kind: 'song', songId: song.id, title: song.title, arrangementId, note: '' }
}

export function textItem(title: string, text: string): ServiceItem {
  return { id: newId(), kind: 'text', title: title.trim() || 'Slides', text, note: '' }
}

export function headingItem(title: string): ServiceItem {
  return { id: newId(), kind: 'heading', title: title.trim() || 'Heading', note: '' }
}

export function deckServiceItem(deck: { id: string; name: string }): ServiceItem {
  return { id: newId(), kind: 'deck', deckId: deck.id, title: deck.name, note: '' }
}

export function audioServiceItem(track: { id: string; name: string }): ServiceItem {
  return { id: newId(), kind: 'audio', trackId: track.id, title: track.name, note: '' }
}

/** An audio track as an item for the grid: no slides, a player instead. */
export function audioItem(track: AudioTrack, serviceItemId?: string): Item {
  return { id: `audio:${track.id}`, title: track.name, slides: [], audio: track, serviceItemId }
}

export function scriptureItem(title: string, slides: Slide[]): ServiceItem {
  return { id: newId(), kind: 'scripture', title, slides, note: '' }
}

/** Slides for a text item, with ids that stay the same each time it is opened. */
export function textSlides(item: { id: string; title: string; text: string }): Slide[] {
  return buildTextSlides(item.text).map((s, i) => ({ ...s, id: `service:${item.id}:${i}`, label: item.title }))
}

interface Resolved {
  item: Item
  song: Song | null
  arrangementId: string | null
}

/** Turns a service item into slides, fetching songs from the library. Null if its song was deleted. */
async function resolve(entry: ServiceItem): Promise<Resolved | null> {
  switch (entry.kind) {
    case 'song': {
      const song = await window.api.getSong(entry.songId)
      if (!song) return null
      const arrangementId = song.arrangements.some((a) => a.id === entry.arrangementId) ? entry.arrangementId : null
      return {
        item: { id: song.id, title: song.title, slides: buildSongSlides(song, { arrangementId }), serviceItemId: entry.id },
        song,
        arrangementId
      }
    }
    case 'scripture':
      return {
        item: { id: `service:${entry.id}`, title: entry.title, slides: entry.slides, serviceItemId: entry.id },
        song: null,
        arrangementId: null
      }
    case 'text':
      return {
        item: { id: `service:${entry.id}`, title: entry.title, slides: textSlides(entry), serviceItemId: entry.id },
        song: null,
        arrangementId: null
      }
    case 'deck': {
      const deck: Deck | null = await window.slides.getDeck(entry.deckId)
      return deck ? { item: deckItem(deck, entry.id), song: null, arrangementId: null } : null
    }
    case 'audio': {
      const track = await window.slides.getAudio(entry.trackId)
      return track ? { item: audioItem(track, entry.id), song: null, arrangementId: null } : null
    }
    case 'heading':
      return {
        item: { id: `service:${entry.id}`, title: entry.title, slides: [], serviceItemId: entry.id },
        song: null,
        arrangementId: null
      }
  }
}

const MAX_UNDO = 100
/** Edits with the same key within this time (typing a name) are one undo step. */
const MERGE_MS = 1500

let loadOnce: Promise<void> | null = null
let lastKey = ''
let lastAt = 0
let saveTimer: ReturnType<typeof setTimeout> | undefined
let saving: Promise<void> = Promise.resolve()

export const useService = create<ServiceState>((set, get) => {
  /** Write the open service shortly after a change, so a burst of edits is one write. */
  const scheduleSave = (): void => {
    set({ status: 'saving' })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().flush(), 400)
  }

  /**
   * Change the open service, remember the old one for undo, and save. Changes
   * with the same key in quick succession merge into one undo step.
   */
  const change = (fn: (s: Service) => Service, label: string, key = ''): void => {
    const current = get().service
    if (!current) return
    const next = fn(current)
    const now = Date.now()
    const merge = key !== '' && key === lastKey && now - lastAt < MERGE_MS && get().past.length > 0
    lastKey = key
    lastAt = now
    markUndoScope('service')
    set({
      service: next,
      past: merge ? get().past : [...get().past.slice(-(MAX_UNDO - 1)), { service: current, label }],
      future: []
    })
    scheduleSave()
  }

  /** Put the grid in step after undo or redo changed the item on it. */
  const refreshShown = (): void => {
    const app = useApp.getState()
    const id = app.selected?.serviceItemId
    const entry = id ? get().service?.items.find((i) => i.id === id) : undefined
    if (id && !entry && app.selected) useApp.setState({ selected: { ...app.selected, serviceItemId: undefined } })
    if (entry && entry.kind !== 'song') void resolve(entry).then((r) => r && app.showItem(r.item))
  }

  const switchTo = async (service: Service): Promise<void> => {
    await get().flush()
    lastKey = ''
    set({ service, status: 'saved', past: [], future: [] })
    await window.api.setCurrentServiceId(service.id)
    await get().refreshList()
  }

  return {
    service: null,
    list: [],
    status: 'saved',
    past: [],
    future: [],

    load() {
      // React runs effects twice in development; load (and maybe create) only once.
      loadOnce ??= (async () => {
        const id = await window.api.getCurrentServiceId()
        const saved = id ? await window.api.getService(id) : null
        const list = await window.api.listServices()
        const service = saved ?? (list[0] ? await window.api.getService(list[0].id) : null)
        if (service) {
          set({ service, list, status: 'saved' })
          await window.api.setCurrentServiceId(service.id)
        } else {
          // First run: start an empty service for the coming Sunday.
          const created = await window.api.saveService(blankService())
          await window.api.setCurrentServiceId(created.id)
          set({ service: created, list: await window.api.listServices(), status: 'saved' })
        }
        // Start with the first item of the service on the grid.
        const first = get().service?.items.find((i) => i.kind !== 'heading')
        if (first && !useApp.getState().selected) await get().show(first.id)
      })()
      return loadOnce
    },

    async refreshList() {
      set({ list: await window.api.listServices() })
    },

    add(items, index = null) {
      if (items.length === 0) return
      change(
        (s) => ({ ...s, items: insertItems(s.items, index, items) }),
        items.length === 1 ? `Add “${items[0].title}”` : `Add ${items.length} items`
      )
    },

    move(from, to) {
      const title = get().service?.items[from]?.title ?? 'item'
      change((s) => ({ ...s, items: moveItem(s.items, from, to) }), `Move “${title}”`)
    },

    remove(id) {
      const title = get().service?.items.find((i) => i.id === id)?.title ?? 'item'
      change((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }), `Remove “${title}”`)
      const app = useApp.getState()
      if (app.selected?.serviceItemId === id) useApp.setState({ selected: { ...app.selected, serviceItemId: undefined } })
    },

    update(id, patch) {
      const title = get().service?.items.find((i) => i.id === id)?.title ?? 'item'
      const what = 'note' in patch ? 'note of' : 'arrangementId' in patch ? 'arrangement of' : ''
      change((s) => ({
        ...s,
        items: s.items.map((i) => (i.id === id ? ({ ...i, ...patch, id, kind: i.kind } as ServiceItem) : i))
      }), `Change ${what ? `${what} ` : ''}“${title}”`)
      // Keep the grid in step when the item on it changes.
      const entry = get().service?.items.find((i) => i.id === id)
      const app = useApp.getState()
      if (entry && app.selected?.serviceItemId === id && entry.kind !== 'song') {
        void resolve(entry).then((r) => r && app.showItem(r.item))
      }
    },

    setInfo(info) {
      change((s) => ({ ...s, ...info }), info.date !== undefined && info.name === undefined ? 'Change the date' : 'Rename the service', 'info')
    },

    async create() {
      const created = await window.api.saveService(blankService())
      await switchTo(created)
    },

    async open(id) {
      if (id === get().service?.id) return
      const service = await window.api.getService(id)
      if (service) await switchTo(service)
    },

    async removeService() {
      const service = get().service
      if (!service) return
      const answer = await confirmDialog({
        title: `Delete “${service.name}”?`,
        body: 'The order of service is removed. Songs stay in the library. This cannot be undone.',
        confirmLabel: 'Delete service',
        danger: true
      })
      if (answer !== 'confirm') return
      clearTimeout(saveTimer)
      await saving
      await window.api.deleteService(service.id)
      const list = await window.api.listServices()
      const next = list[0] ? await window.api.getService(list[0].id) : await window.api.saveService(blankService())
      set({ service: null })
      if (next) await switchTo(next)
      toast(`Deleted “${service.name}”`)
    },

    async exportFile() {
      const service = get().service
      if (!service) return
      await get().flush()
      if (await window.api.exportService(service.id)) toast(`Saved “${service.name}” to a file`)
    },

    async importFile() {
      await get().flush()
      const result = await window.api.importService()
      if (!result.ok) {
        if (result.error) toast(result.error)
        return
      }
      await switchTo(result.service)
      if (result.addedSongs) await useApp.getState().refreshLibrary()
      toast(
        result.addedSongs
          ? `Opened “${result.service.name}” and added ${result.addedSongs} new ${result.addedSongs === 1 ? 'song' : 'songs'} to the library`
          : `Opened “${result.service.name}”`
      )
    },

    async show(id) {
      const entry = get().service?.items.find((i) => i.id === id)
      if (!entry) return false
      const resolved = await resolve(entry)
      if (!resolved) {
        toast(`“${entry.title}” is no longer in the library`)
        return false
      }
      const app = useApp.getState()
      if (app.mode !== 'present') app.setMode('present')
      app.showItem(resolved.item, resolved.song, resolved.arrangementId)
      return true
    },

    async goLive(id) {
      if (!(await get().show(id))) return
      const app = useApp.getState()
      // Audio "goes live" by playing; the screens stay as they are.
      if (app.selected?.audio) useAudio.getState().load(app.selected.audio, true)
      else if (app.selected?.slides.length) app.goLive(0)
    },

    async showNeighbour(delta) {
      const items = get().service?.items ?? []
      const current = useApp.getState().selected?.serviceItemId
      const index = current ? items.findIndex((i) => i.id === current) : -1
      const next = neighbourWithSlides(items, index === -1 && delta === -1 ? items.length : index, delta)
      if (next !== null) await get().show(items[next].id)
    },

    undo() {
      const { past, future, service } = get()
      const step = past[past.length - 1]
      if (!step || !service) return
      lastKey = ''
      set({ service: step.service, past: past.slice(0, -1), future: [...future, { service, label: step.label }] })
      scheduleSave()
      refreshShown()
      toast(`Undone: ${step.label}`)
    },

    redo() {
      const { past, future, service } = get()
      const step = future[future.length - 1]
      if (!step || !service) return
      lastKey = ''
      set({ service: step.service, future: future.slice(0, -1), past: [...past, { service, label: step.label }] })
      scheduleSave()
      refreshShown()
      toast(`Redone: ${step.label}`)
    },

    async flush() {
      clearTimeout(saveTimer)
      const service = get().service
      if (!service || get().status !== 'saving') return saving
      saving = saving
        .then(async () => {
          await window.api.saveService(service)
          // A newer change may have come in while saving; it schedules its own write.
          if (get().service === service) set({ status: 'saved' })
          void get().refreshList()
        })
        .catch(() => set({ status: 'error' }))
      return saving
    }
  }
})

setServiceNeighbour(async (serviceItemId, delta) => {
  const items = useService.getState().service?.items ?? []
  const index = items.findIndex((i) => i.id === serviceItemId)
  if (index === -1) return null
  const next = neighbourWithSlides(items, index, delta)
  if (next === null) return null
  const resolved = await resolve(items[next])
  return resolved && resolved.item.slides.length ? resolved : null
})

/**
 * Adds whatever is on the slide grid to the service: the song (with the
 * arrangement chosen) or the Bible passage as it looks now.
 */
export function addSelectionToService(index: number | null = null): boolean {
  const { selected, song, arrangementId } = useApp.getState()
  if (!selected || (selected.slides.length === 0 && !selected.audio)) return false
  const existing = useService.getState().service?.items.find((i) => i.id === selected.serviceItemId)
  const entry: ServiceItem =
    song && song.id === selected.id
      ? songItem(song, arrangementId)
      : existing
        ? { ...existing, id: newId() }
        : selected.deckId
          ? deckServiceItem({ id: selected.deckId, name: selected.title })
          : selected.audio
            ? audioServiceItem(selected.audio)
            : scriptureItem(selected.title, selected.slides)
  useService.getState().add([entry], index)
  toast(`Added “${entry.title}” to the service`)
  return true
}

// Save before the window closes, so the last change is never lost.
window.addEventListener('beforeunload', () => void useService.getState().flush())
