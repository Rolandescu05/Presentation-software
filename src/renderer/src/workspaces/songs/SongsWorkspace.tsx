import { useEffect, type ReactNode } from 'react'
import { LANGUAGES } from '@shared/text'
import { lastUsedText, longDate } from '@shared/usage'
import { openMenuAt } from '../../components/ContextMenu'
import { toast } from '../../components/Dialogs'
import { blankSong, useEditor } from '../../editorStore'
import { songMenu } from '../../songActions'
import { useApp, type EditorTab } from '../../store'
import { undoScopeFor } from '../../undoScope'
import { LibraryPanel } from '../LibraryPanel'
import { AppearanceTab } from './AppearanceTab'
import { ArrangementTab } from './ArrangementTab'
import { ChordsTab } from './ChordsTab'
import { DetailsTab } from './DetailsTab'
import { LyricsTab } from './LyricsTab'
import { SongPreview } from './SongPreview'
import { Icon } from '../../components/Icon'

const TABS: { id: EditorTab; label: string }[] = [
  { id: 'lyrics', label: 'Lyrics' },
  { id: 'chords', label: 'Chords' },
  { id: 'arrangement', label: 'Arrangement' },
  { id: 'appearance', label: 'Font and background' },
  { id: 'details', label: 'Details' }
]

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

let handledNonce = 0

/** Open whatever the library menu or a click asked for, after asking about unsaved changes. */
function useEditorRequests(): void {
  const request = useApp((s) => s.editorRequest)
  useEffect(() => {
    if (!request || request.nonce === handledNonce) return
    handledNonce = request.nonce
    let cancelled = false
    void (async () => {
      const editor = useEditor.getState()
      if (request.songId && editor.draft?.id === request.songId) {
        editor.setTab(request.tab)
        return
      }
      if (!(await editor.confirmLeave()) || cancelled) return
      if (request.songId) {
        const song = await window.api.getSong(request.songId)
        if (!song || cancelled) return
        editor.load(song)
      } else {
        const library = useApp.getState().library
        const root = library?.folders.find((f) => f.parentId === null)?.id ?? null
        editor.load(blankSong(request.folderId ?? root), true)
      }
      editor.setTab(request.tab)
    })()
    return () => {
      cancelled = true
    }
  }, [request])
}

function EditorKeys(): null {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey)) return
      const editor = useEditor.getState()
      const key = e.key.toLowerCase()
      // The service panel handles its own undo (see useShortcuts).
      if ((key === 'z' || key === 'y') && undoScopeFor(e.target, true) === 'service') return
      if (key === 's') {
        e.preventDefault()
        void editor.save()
      } else if (key === 'z' && !isTyping(e.target)) {
        e.preventDefault()
        if (e.shiftKey) editor.redo()
        else editor.undo()
      } else if (key === 'y' && !isTyping(e.target)) {
        e.preventDefault()
        editor.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return null
}

function Editor(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const tab = useEditor((s) => s.tab)
  const dirty = useEditor((s) => s.dirty)
  const saving = useEditor((s) => s.saving)
  const isNew = useEditor((s) => s.original === null)
  const canUndo = useEditor((s) => s.undoStack.length > 0)
  const canRedo = useEditor((s) => s.redoStack.length > 0)
  const { setTab, update, save, revert, undo, redo } = useEditor.getState()
  const library = useApp((s) => s.library)
  const libSong = library?.songs.find((s) => s.id === draft.id)
  const language = LANGUAGES.find((l) => l.code === draft.language)?.name

  return (
    <section className="editor" aria-label="Song editor">
      <header className="editor-head">
        <input
          className="editor-title"
          value={draft.title}
          placeholder="Song title"
          aria-label="Song title"
          autoFocus={isNew}
          onChange={(e) => update((s) => ({ ...s, title: e.target.value }), 'title')}
        />
        <div className="editor-meta">
          {[draft.authors, draft.defaultKey && `Key of ${draft.defaultKey}`, language].filter(Boolean).join(' · ') ||
            'Add the authors, key and language on the Details tab.'}
          {libSong && (
            <span className="editor-used" title={libSong.lastUsed ? longDate(libSong.lastUsed) : 'Not shown live yet'}>
              {' · '}
              {lastUsedText(libSong.lastUsed)}
            </span>
          )}
        </div>
        <div className="editor-head-actions">
          <button
            className="secondary"
            disabled={isNew}
            onClick={async () => {
              if (dirty && !(await save())) return
              useApp.getState().setMode('present')
              void useApp.getState().selectSong(draft.id)
            }}
          >
            Show in Present
          </button>
          <button
            className="icon-button"
            aria-label="More actions"
            title="More actions"
            disabled={!libSong}
            onClick={(e) => {
              if (!libSong) return
              const rect = e.currentTarget.getBoundingClientRect()
              openMenuAt({ clientX: rect.left - 180, clientY: rect.bottom + 4, currentTarget: e.currentTarget }, songMenu(libSong))
            }}
          >
            <Icon name="more" size={16} />
          </button>
        </div>
      </header>

      <nav className="editor-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <div className="editor-scroll">
        {tab === 'lyrics' && <LyricsTab />}
        {tab === 'chords' && <ChordsTab />}
        {tab === 'arrangement' && <ArrangementTab key={draft.id} />}
        {tab === 'appearance' && <AppearanceTab />}
        {tab === 'details' && <DetailsTab key={draft.id} />}
      </div>

      <footer className={`save-bar ${dirty ? 'dirty' : ''}`}>
        <span className="save-state">{isNew ? 'New song, not saved yet' : dirty ? 'Unsaved changes' : 'All changes saved'}</span>
        <button className="secondary" disabled={!canUndo} onClick={undo} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button className="secondary" disabled={!canRedo} onClick={redo} title="Redo (Ctrl+Y)">
          Redo
        </button>
        {!isNew && (
          <button className="secondary" disabled={!dirty} onClick={revert}>
            Revert
          </button>
        )}
        <button
          className="primary"
          disabled={(!dirty && !isNew) || saving}
          onClick={() => {
            if (!draft.sections.some((s) => s.body.trim())) toast('Saved without lyrics. Add them any time.')
            void save()
          }}
        >
          {saving ? 'Saving…' : 'Save'} <kbd>Ctrl+S</kbd>
        </button>
      </footer>
    </section>
  )
}

/** The Songs workspace: library, editor and a live preview of the slides. */
export function SongsWorkspace(): ReactNode {
  useEditorRequests()
  const draft = useEditor((s) => s.draft)
  const tab = useEditor((s) => s.tab)
  const openEditor = useApp((s) => s.openEditor)
  const openImport = useApp((s) => s.openImport)

  return (
    <div className="songs-workspace">
      <EditorKeys />
      <LibraryPanel activeId={draft?.id ?? null} onOpen={(id) => openEditor(id, useEditor.getState().tab)} />
      {draft ? (
        <>
          <Editor />
          <SongPreview song={draft} stageFirst={tab === 'chords'} />
        </>
      ) : (
        <div className="editor-empty">
          <h1>Songs</h1>
          <p>Pick a song in the library to edit it, or right-click it to choose what to change.</p>
          <div className="editor-empty-actions">
            <button className="primary" onClick={() => openEditor(null)}>
              New song
            </button>
            <button className="secondary" onClick={() => openImport()}>
              Import song files…
            </button>
            <button className="secondary" onClick={() => openImport({ paste: true })}>
              Paste lyrics…
            </button>
            <button className="secondary" onClick={() => useApp.getState().setSongbookImportOpen(true)}>
              Import songbook…
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
