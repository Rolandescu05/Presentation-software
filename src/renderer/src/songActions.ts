import { APP_NAME } from '@shared/app-info'
import { stripChords } from '@shared/chordpro'
import { prefersFlats, transposeKey, transposeText, usesGermanNames } from '@shared/chords'
import { toChordPro, toOpenLyrics } from '@shared/formats'
import { sectionsToText } from '@shared/songtext'
import type { Folder, LibrarySong, Song, SongStyle, SongTheme } from '@shared/types'
import type { MenuItem } from './components/ContextMenu'
import { confirmDialog, promptDialog, toast } from './components/Dialogs'
import { useEditor } from './editorStore'
import { songItem, useService } from './serviceStore'
import { useApp, type EditorTab } from './store'

/** Change a saved song. If it is open in the editor, the change goes into the editor instead. */
export async function modifySong(id: string, change: (song: Song) => Song, done: string): Promise<void> {
  const editor = useEditor.getState()
  if (editor.draft?.id === id) {
    editor.update(change)
    toast(`${done} in the editor. Save to keep it.`)
    return
  }
  const song = await window.api.getSong(id)
  if (!song) return
  const saved = await window.api.saveSong(change(song))
  await useApp.getState().songSaved(saved)
  toast(`${done}: “${saved.title}”`)
}

export function transposeSong(song: Song, semitones: number): Song {
  const all = song.sections.map((s) => s.body).join('\n')
  const german = usesGermanNames(all)
  const key = song.defaultKey ? transposeKey(song.defaultKey, semitones, german) : ''
  const flats = key ? prefersFlats(key) : semitones < 0
  return {
    ...song,
    defaultKey: key,
    sections: song.sections.map((s) => ({ ...s, body: transposeText(s.body, semitones, { flats, german }) }))
  }
}

function fileSafe(title: string): string {
  return title.replace(/[<>:"/\\|?*]+/g, '').trim() || 'song'
}

export async function exportSong(id: string, format: 'chordpro' | 'openlyrics' | 'text'): Promise<void> {
  const song = await window.api.getSong(id)
  if (!song) return
  const name = fileSafe(song.title)
  const [file, text] =
    format === 'chordpro'
      ? [`${name}.cho`, toChordPro(song)]
      : format === 'openlyrics'
        ? [`${name}.xml`, toOpenLyrics(song, APP_NAME)]
        : [`${name}.txt`, plainText(song)]
  if (await window.api.saveTextFile(file, text)) toast(`Exported “${song.title}”`)
}

/** Lyrics without chords, with [Verse 1] headings, as most apps can import. */
function plainText(song: Song): string {
  const sections = song.sections.map((s) => ({ ...s, body: s.body.split('\n').map(stripChords).join('\n') }))
  return `${song.title}\n\n${sectionsToText(sections)}\n`
}

async function deleteSongWithConfirm(song: LibrarySong): Promise<void> {
  const answer = await confirmDialog({
    title: `Delete “${song.title}”?`,
    body: 'The song, its arrangements and its look are removed from the library. This cannot be undone.',
    confirmLabel: 'Delete song',
    danger: true
  })
  if (answer !== 'confirm') return
  if (useEditor.getState().draft?.id === song.id) useEditor.getState().load(null)
  await window.api.deleteSong(song.id)
  await useApp.getState().songDeleted(song.id)
  toast(`Deleted “${song.title}”`)
}

function folderPath(folder: Folder, folders: Folder[]): string {
  const parts = [folder.name]
  let parent = folders.find((f) => f.id === folder.parentId)
  while (parent && parent.parentId !== null) {
    parts.unshift(parent.name)
    parent = folders.find((f) => f.id === parent!.parentId)
  }
  return parts.join(' › ')
}

/** The right-click menu for a song in the library. */
export function songMenu(song: LibrarySong): MenuItem[] {
  const app = useApp.getState()
  const folders = app.library?.folders ?? []
  const edit = (tab: EditorTab) => () => app.openEditor(song.id, tab)
  return [
    { heading: song.title },
    {
      label: 'Show slides',
      hint: app.mode === 'present' ? undefined : 'Present',
      onSelect: () => {
        app.setMode('present')
        void app.selectSong(song.id)
      }
    },
    {
      label: 'Add to service',
      onSelect: () => {
        useService.getState().add([songItem(song)])
        toast(`Added “${song.title}” to the service`)
      }
    },
    'divider',
    { label: 'Edit lyrics and sections…', onSelect: edit('lyrics') },
    { label: 'Edit chords…', onSelect: edit('chords') },
    { label: 'Arrangements…', onSelect: edit('arrangement') },
    { label: 'Font size and background…', onSelect: edit('appearance') },
    { label: 'Song details…', onSelect: edit('details') },
    'divider',
    {
      label: 'Transpose',
      submenu: [
        { label: 'Up a half step', onSelect: () => void modifySong(song.id, (s) => transposeSong(s, 1), 'Transposed up') },
        { label: 'Down a half step', onSelect: () => void modifySong(song.id, (s) => transposeSong(s, -1), 'Transposed down') },
        { label: 'Up a whole step', onSelect: () => void modifySong(song.id, (s) => transposeSong(s, 2), 'Transposed up') },
        { label: 'Down a whole step', onSelect: () => void modifySong(song.id, (s) => transposeSong(s, -2), 'Transposed down') }
      ]
    },
    {
      label: 'Copy look',
      onSelect: () =>
        void window.api.getSong(song.id).then((s) => {
          if (!s) return
          app.copyStyle(s.style)
          toast('Look copied. Right-click another song and choose Paste look.')
        })
    },
    {
      label: 'Paste look',
      disabled: !app.copiedStyle,
      onSelect: () => {
        const style = useApp.getState().copiedStyle
        if (style) void modifySong(song.id, (s) => ({ ...s, style: { ...style } }), 'Look pasted')
      }
    },
    {
      label: 'Apply theme',
      disabled: app.themes.length === 0,
      submenu: app.themes.map((t) => ({
        label: t.name,
        onSelect: () => void modifySong(song.id, (s) => ({ ...s, style: { ...t.style } }), `Theme “${t.name}” applied`)
      }))
    },
    'divider',
    {
      label: 'Duplicate',
      onSelect: () =>
        void window.api.duplicateSong(song.id).then(async (copy) => {
          await app.refreshLibrary()
          if (copy) toast(`Made “${copy.title}”`)
        })
    },
    {
      label: 'Move to folder',
      submenu: folders.map((f) => ({
        label: folderPath(f, folders),
        checked: f.id === song.folderId,
        disabled: f.id === song.folderId,
        onSelect: () =>
          void window.api.moveSong(song.id, f.id).then(async () => {
            await app.refreshLibrary()
            const draft = useEditor.getState().draft
            if (draft?.id === song.id) useEditor.setState({ draft: { ...draft, folderId: f.id } })
          })
      }))
    },
    {
      label: 'Export',
      submenu: [
        { label: 'ChordPro (.cho)', onSelect: () => void exportSong(song.id, 'chordpro') },
        { label: 'OpenLyrics (.xml)', onSelect: () => void exportSong(song.id, 'openlyrics') },
        { label: 'Plain text (.txt)', onSelect: () => void exportSong(song.id, 'text') }
      ]
    },
    'divider',
    { label: 'Delete song…', danger: true, onSelect: () => void deleteSongWithConfirm(song) }
  ]
}

export async function newFolder(parentId: string | null): Promise<void> {
  const name = await promptDialog({ title: 'New folder', label: 'Folder name', confirmLabel: 'Create folder' })
  if (!name) return
  await window.api.createFolder(name, parentId)
  await useApp.getState().refreshLibrary()
}

/** The right-click menu for a folder in the library. */
export function folderMenu(folder: Folder): MenuItem[] {
  const app = useApp.getState()
  const isRoot = folder.parentId === null
  return [
    { heading: folder.name },
    { label: 'New song here', onSelect: () => app.openEditor(null, 'lyrics', folder.id) },
    { label: 'Import songs into this folder…', onSelect: () => app.openImport({ folderId: folder.id }) },
    { label: 'New folder inside…', onSelect: () => void newFolder(folder.id) },
    {
      label: 'Apply theme to all its songs',
      disabled: app.themes.length === 0,
      submenu: app.themes.map((t) => ({ label: t.name, onSelect: () => void applyThemeToFolder(t, folder) }))
    },
    'divider',
    {
      label: 'Rename…',
      onSelect: async () => {
        const name = await promptDialog({ title: 'Rename folder', label: 'Folder name', value: folder.name, confirmLabel: 'Rename' })
        if (!name) return
        await window.api.renameFolder(folder.id, name)
        await app.refreshLibrary()
      }
    },
    {
      label: 'Delete folder…',
      danger: true,
      disabled: isRoot,
      onSelect: async () => {
        const answer = await confirmDialog({
          title: `Delete the folder “${folder.name}”?`,
          body: 'Its songs are not deleted: they move to the folder above.',
          confirmLabel: 'Delete folder',
          danger: true
        })
        if (answer !== 'confirm') return
        await window.api.deleteFolder(folder.id)
        await app.refreshLibrary()
      }
    }
  ]
}

/** The menu behind the library's + button. */
export function addMenu(): MenuItem[] {
  const app = useApp.getState()
  return [
    { label: 'New song', hint: 'Ctrl+N', onSelect: () => app.openEditor(null, 'lyrics') },
    { label: 'Import song files…', hint: 'Ctrl+I', onSelect: () => app.openImport() },
    { label: 'Paste lyrics…', onSelect: () => app.openImport({ paste: true }) },
    { label: 'Import songbook…', onSelect: () => app.setSongbookImportOpen(true) },
    'divider',
    { label: 'New folder…', onSelect: () => void newFolder(null) }
  ]
}

/** Two looks are the same theme when every setting matches. */
export function sameStyle(a: SongStyle, b: SongStyle): boolean {
  const stable = (v: unknown): string =>
    v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(v ?? null)
  return stable(a) === stable(b)
}

/** Ask for a name and save this look as a new theme. */
export async function saveStyleAsTheme(style: SongStyle): Promise<SongTheme | null> {
  const name = await promptDialog({
    title: 'Save as theme',
    label: 'Theme name, e.g. Christmas, Romanian songs, Youth evening',
    confirmLabel: 'Save theme'
  })
  if (!name) return null
  const theme: SongTheme = { id: crypto.randomUUID(), name, style: { ...style } }
  useApp.getState().setThemes(await window.api.saveTheme(theme))
  toast(`Saved the theme “${name}”`)
  return theme
}

async function applyThemeToFolder(theme: SongTheme, folder: Folder): Promise<void> {
  const answer = await confirmDialog({
    title: `Apply “${theme.name}” to every song in “${folder.name}”?`,
    body: 'Font size, lines per slide, text colour and background of each song in this folder and its subfolders are replaced.',
    confirmLabel: 'Apply theme'
  })
  if (answer !== 'confirm') return
  const count = await window.api.applyStyleToFolder(folder.id, theme.style)
  const app = useApp.getState()
  await app.refreshLibrary()
  // Refresh slides already on screen, and the editor if it has no edits of its own.
  const ids = new Set([app.selected?.id, app.liveItem?.id, useEditor.getState().draft?.id].filter((x): x is string => !!x))
  for (const id of ids) {
    const song = await window.api.getSong(id)
    if (!song) continue
    await useApp.getState().songSaved(song)
    const editor = useEditor.getState()
    if (editor.draft?.id === id && !editor.dirty) editor.load(song)
  }
  toast(`Applied “${theme.name}” to ${count} ${count === 1 ? 'song' : 'songs'}`)
}

/** The right-click menu for a theme in the Font and background tab. */
export function themeMenu(theme: SongTheme, current: SongStyle): MenuItem[] {
  const app = useApp.getState()
  return [
    { heading: theme.name },
    {
      label: 'Update with this song’s look',
      onSelect: async () => {
        app.setThemes(await window.api.saveTheme({ ...theme, style: { ...current } }))
        toast(`Updated “${theme.name}”. Songs that used it keep their look until you apply it again.`)
      }
    },
    {
      label: 'Rename…',
      onSelect: async () => {
        const name = await promptDialog({ title: 'Rename theme', label: 'Theme name', value: theme.name, confirmLabel: 'Rename' })
        if (name) app.setThemes(await window.api.saveTheme({ ...theme, name }))
      }
    },
    'divider',
    {
      label: 'Delete theme…',
      danger: true,
      onSelect: async () => {
        const answer = await confirmDialog({
          title: `Delete the theme “${theme.name}”?`,
          body: 'Songs that use this look keep it. Only the saved theme is removed.',
          confirmLabel: 'Delete theme',
          danger: true
        })
        if (answer === 'confirm') app.setThemes(await window.api.deleteTheme(theme.id))
      }
    }
  ]
}
