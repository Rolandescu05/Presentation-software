import { create } from 'zustand'
import type { MediaImportResult } from '@shared/ipc'
import type { MediaItem } from '@shared/types'
import { confirmDialog, promptDialog, toast } from '../components/Dialogs'

interface MediaState {
  items: MediaItem[]
  loaded: boolean
  busy: boolean
  load(): Promise<void>
  /** Ask for files with the Windows file dialog. */
  addFromDialog(): Promise<MediaItem[]>
  /** Files dropped on a media grid. */
  addFiles(files: File[]): Promise<MediaItem[]>
  rename(item: MediaItem): Promise<void>
  remove(item: MediaItem): Promise<void>
}

function report(result: MediaImportResult): MediaItem[] {
  const n = result.added.length
  if (result.errors.length) toast(`${n ? `Added ${n}. ` : ''}${result.errors[0]}${result.errors.length > 1 ? ` (and ${result.errors.length - 1} more)` : ''}`)
  else if (n) toast(n === 1 ? `Added “${result.added[0].name}”` : `Added ${n} backgrounds`)
  return result.added
}

/** The background library: pictures and videos shared by Present, the song editor and the logo screen. */
export const useMedia = create<MediaState>((set, get) => ({
  items: [],
  loaded: false,
  busy: false,

  async load() {
    set({ items: await window.api.listMedia(), loaded: true })
  },

  async addFromDialog() {
    set({ busy: true })
    try {
      const added = report(await window.api.importMedia())
      await get().load()
      return added
    } finally {
      set({ busy: false })
    }
  },

  async addFiles(files) {
    if (files.length === 0) return []
    set({ busy: true })
    try {
      const added = report(await window.api.importMediaFiles(files))
      await get().load()
      return added
    } finally {
      set({ busy: false })
    }
  },

  async rename(item) {
    const name = await promptDialog({ title: 'Rename background', label: 'Name', value: item.name, confirmLabel: 'Rename' })
    if (!name?.trim()) return
    await window.api.renameMedia(item.file, name.trim())
    await get().load()
  },

  async remove(item) {
    const answer = await confirmDialog({
      title: `Remove “${item.name}” from the backgrounds?`,
      body: 'Songs that use it keep showing it. Otherwise the copy in the library folder is deleted; your original file is not touched.',
      confirmLabel: 'Remove',
      danger: true
    })
    if (answer !== 'confirm') return
    await window.api.removeMedia(item.file)
    await get().load()
  }
}))
