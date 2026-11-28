import { create } from 'zustand'
import { defaultSongStyle, type SectionType, type Song, type SongSection } from '@shared/types'
import { confirmDialog, toast } from './components/Dialogs'
import { useApp, type EditorTab } from './store'
import { markUndoScope } from './undoScope'

export const newId = (): string => crypto.randomUUID()

/** A blank song with one empty verse, not saved until the first Save. */
export function blankSong(folderId: string | null): Song {
  const verse: SongSection = { id: newId(), type: 'verse', number: 1, label: '', body: '' }
  return {
    id: newId(),
    folderId,
    title: '',
    authors: '',
    copyright: '',
    ccliNumber: '',
    defaultKey: '',
    language: '',
    tempo: null,
    tags: [],
    style: { ...defaultSongStyle },
    sections: [verse],
    arrangement: [],
    arrangements: [{ id: newId(), name: 'Default', order: [] }]
  }
}

/** The next free number for a new section of this type: Verse 3 after Verse 2. */
export function nextNumber(song: Song, type: SectionType): number | null {
  const same = song.sections.filter((s) => s.type === type)
  if (type !== 'verse' && same.length === 0) return null
  return Math.max(0, ...same.map((s) => s.number ?? 1)) + 1
}

interface EditorState {
  /** As last saved; null for a song that was never saved. */
  original: Song | null
  draft: Song | null
  tab: EditorTab
  dirty: boolean
  saving: boolean
  undoStack: Song[]
  redoStack: Song[]
  /** Last edit "kind", so typing in one field is one undo step. */
  lastEditKey: string
  lastEditAt: number

  load(song: Song | null, isNew?: boolean): void
  setTab(tab: EditorTab): void
  /** Change the draft. Edits with the same key in quick succession merge into one undo step. */
  update(change: (song: Song) => Song, key?: string): void
  undo(): void
  redo(): void
  revert(): void
  save(): Promise<boolean>
  /** Before leaving a changed song: save it, drop the changes, or stay. True to go on. */
  confirmLeave(): Promise<boolean>
}

/** Keep the default arrangement and Song.arrangement in step. */
function withArrangement(song: Song): Song {
  const ids = new Set(song.sections.map((s) => s.id))
  const arrangements = song.arrangements.map((a) => ({ ...a, order: a.order.filter((id) => ids.has(id)) }))
  return { ...song, arrangements, arrangement: arrangements[0]?.order ?? [] }
}

export const useEditor = create<EditorState>((set, get) => ({
  original: null,
  draft: null,
  tab: 'lyrics',
  dirty: false,
  saving: false,
  undoStack: [],
  redoStack: [],
  lastEditKey: '',
  lastEditAt: 0,

  load(song, isNew = false) {
    if (song) markUndoScope('editor')
    set({
      original: isNew ? null : song,
      draft: song,
      dirty: isNew,
      undoStack: [],
      redoStack: [],
      lastEditKey: ''
    })
  },

  setTab: (tab) => set({ tab }),

  update(change, key = '') {
    const { draft, undoStack, lastEditKey, lastEditAt } = get()
    if (!draft) return
    const now = Date.now()
    const merge = key !== '' && key === lastEditKey && now - lastEditAt < 1500
    const next = withArrangement(change(draft))
    markUndoScope('editor')
    set({
      draft: next,
      dirty: true,
      undoStack: merge ? undoStack : [...undoStack.slice(-99), draft],
      redoStack: [],
      lastEditKey: key,
      lastEditAt: now
    })
  },

  undo() {
    const { undoStack, draft, redoStack } = get()
    const previous = undoStack[undoStack.length - 1]
    if (!previous || !draft) return
    markUndoScope('editor')
    set({ draft: previous, undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, draft], dirty: true, lastEditKey: '' })
  },

  redo() {
    const { undoStack, draft, redoStack } = get()
    const next = redoStack[redoStack.length - 1]
    if (!next || !draft) return
    markUndoScope('editor')
    set({ draft: next, redoStack: redoStack.slice(0, -1), undoStack: [...undoStack, draft], dirty: true, lastEditKey: '' })
  },

  revert() {
    const { original } = get()
    if (original) set({ draft: original, dirty: false, undoStack: [], redoStack: [], lastEditKey: '' })
  },

  async save() {
    const { draft, saving } = get()
    if (!draft || saving) return false
    set({ saving: true })
    try {
      const toSave = { ...draft, title: draft.title.trim() || 'Untitled song' }
      // Drop sections left completely empty.
      toSave.sections = toSave.sections.filter((s) => s.body.trim() !== '' || toSave.sections.length === 1)
      const saved = await window.api.saveSong(withArrangement(toSave))
      // Keep anything typed while the save was on its way.
      const changedMeanwhile = get().draft !== draft
      set({ original: saved, draft: changedMeanwhile ? get().draft : saved, dirty: changedMeanwhile, lastEditKey: '' })
      await useApp.getState().songSaved(saved)
      toast(`Saved “${saved.title}”`)
      return true
    } catch (error) {
      toast(`Could not save: ${(error as Error).message}`)
      return false
    } finally {
      set({ saving: false })
    }
  },

  async confirmLeave() {
    const { dirty, draft } = get()
    if (!dirty || !draft) return true
    const answer = await confirmDialog({
      title: `Save changes to “${draft.title || 'Untitled song'}”?`,
      body: 'Your changes will be lost if you don’t save them.',
      confirmLabel: 'Save',
      altLabel: 'Don’t save'
    })
    if (answer === 'cancel') return false
    if (answer === 'confirm') return get().save()
    get().revert()
    set({ dirty: false })
    return true
  }
}))
