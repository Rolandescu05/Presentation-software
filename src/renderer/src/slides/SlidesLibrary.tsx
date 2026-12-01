import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { buildDeckSlides, folderPath, formatTrackTime, searchSlideLibrary, type SlideFolder, type SlideLibrary, type SlideLibraryItem } from '@shared/deck'
import { queryWords } from '@shared/search'
import { AudienceSlide } from '../components/AudienceSlide'
import { openMenuAt, type MenuItem } from '../components/ContextMenu'
import { toast } from '../components/Dialogs'
import { Icon } from '../components/Icon'
import { Scaled } from '../components/Scaled'
import { useAudio } from '../audio/audioStore'
import { audioItem, audioServiceItem, deckServiceItem, useService } from '../serviceStore'
import { useApp } from '../store'
import { deckItem, useSlides } from './slidesStore'

/** Dragging a deck or track carries its id: onto a folder to move it, onto the service to add it. */
export const SLIDE_ITEM_MIME = 'application/x-vespers-slide-item'
const SLIDE_FOLDER_MIME = 'application/x-vespers-slide-folder'

const hasFiles = (e: DragEvent): boolean => e.dataTransfer.types.includes('Files')
const filePaths = (e: DragEvent): string[] => [...e.dataTransfer.files].map((f) => window.slides.pathForFile(f)).filter(Boolean)

/** Show a deck in Present, or play a track. */
export async function presentItem(item: { id: string; kind: 'deck' | 'audio' }): Promise<void> {
  await useSlides.getState().flush()
  const app = useApp.getState()
  if (item.kind === 'deck') {
    const deck = await window.slides.getDeck(item.id)
    if (!deck) return
    app.setMode('present')
    app.showItem(deckItem(deck))
  } else {
    const track = await window.slides.getAudio(item.id)
    if (!track) return
    app.setMode('present')
    app.showItem(audioItem(track))
    useAudio.getState().load(track, true)
  }
}

export function addToService(item: { id: string; kind: 'deck' | 'audio'; name: string }): void {
  void useSlides.getState().flush()
  useService.getState().add([item.kind === 'deck' ? deckServiceItem(item) : audioServiceItem(item)])
  toast(`Added “${item.name}” to the service`)
}

function moveMenu(library: SlideLibrary, current: string | null, onMove: (folderId: string | null) => void): MenuItem[] {
  return [
    { label: 'Top level', checked: current === null, onSelect: () => onMove(null) },
    ...library.folders
      .map((f) => ({ f, path: folderPath(library.folders, f.id) }))
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, 60)
      .map(({ f, path }) => ({ label: path, checked: f.id === current, onSelect: () => onMove(f.id) }))
  ]
}

export function itemMenu(item: SlideLibraryItem, library: SlideLibrary): MenuItem[] {
  const store = useSlides.getState()
  return [
    { heading: item.name },
    { label: item.kind === 'deck' ? 'Edit slides' : 'Open player', onSelect: () => void store.open(item.id) },
    { label: item.kind === 'deck' ? 'Show in Present' : 'Play', onSelect: () => void presentItem(item) },
    { label: 'Add to service', onSelect: () => addToService(item) },
    'divider',
    { label: 'Rename…', hint: 'F2', onSelect: () => void store.renameItem(item.id) },
    ...(item.kind === 'deck' ? [{ label: 'Duplicate', onSelect: () => void store.duplicateItem(item.id) }] : []),
    { label: 'Move to', submenu: moveMenu(library, item.folderId, (folderId) => void store.moveItem(item.id, folderId)) },
    'divider',
    { label: 'Delete…', hint: 'Del', danger: true, onSelect: () => void store.removeItem(item.id) }
  ]
}

function folderMenu(folder: SlideFolder, library: SlideLibrary): MenuItem[] {
  const store = useSlides.getState()
  const others = library.folders.filter((f) => f.id !== folder.id)
  return [
    { heading: folder.name },
    { label: 'New slides here…', onSelect: () => void store.newDeck(folder.id) },
    { label: 'Import PowerPoint or audio here…', onSelect: () => void store.importFiles(undefined, folder.id) },
    { label: 'New folder inside…', onSelect: () => void store.newFolder(folder.id) },
    'divider',
    { label: 'Rename…', onSelect: () => void store.renameFolder(folder.id) },
    {
      label: 'Move to',
      submenu: moveMenu({ ...library, folders: others }, folder.parentId, (parentId) => void store.moveFolder(folder.id, parentId))
    },
    'divider',
    { label: 'Delete folder…', danger: true, onSelect: () => void store.removeFolder(folder.id) }
  ]
}

function Cover({ item }: { item: SlideLibraryItem }): ReactNode {
  const slide = useMemo(
    () => (item.cover ? buildDeckSlides({ id: item.id, name: item.name, slides: [item.cover] })[0] : null),
    [item.cover, item.id, item.name]
  )
  if (item.kind === 'audio') {
    return (
      <span className="sl-cover audio">
        <Icon name="audio" size={14} />
      </span>
    )
  }
  return (
    <span className="sl-cover">
      <Scaled className="sl-cover-canvas">
        <AudienceSlide slide={slide} />
      </Scaled>
    </span>
  )
}

function ItemRow({ item, depth, folder }: { item: SlideLibraryItem; depth: number; folder?: string }): ReactNode {
  const openId = useSlides((s) => s.openId)
  const library = useSlides((s) => s.library)!
  const playing = useAudio((s) => s.playing && s.track?.id === item.id)
  const detail =
    item.kind === 'deck' ? `${item.slideCount} ${item.slideCount === 1 ? 'slide' : 'slides'}` : item.duration ? formatTrackTime(item.duration) : 'Audio'
  return (
    <li>
      <button
        className={`tree-item sl-item ${openId === item.id ? 'selected' : ''}`}
        style={{ paddingLeft: 12 + Math.max(0, depth) * 14 }}
        onClick={() => void useSlides.getState().open(item.id)}
        onDoubleClick={() => void presentItem(item)}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(SLIDE_ITEM_MIME, item.id)
          e.dataTransfer.effectAllowed = 'copyMove'
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          openMenuAt(e, itemMenu(item, library))
        }}
        onKeyDown={(e) => {
          if (e.key === 'F2') void useSlides.getState().renameItem(item.id)
          else if (e.key === 'Delete') void useSlides.getState().removeItem(item.id)
          else return
          e.preventDefault()
          e.stopPropagation()
        }}
        title={`${item.name}\nDouble-click to ${item.kind === 'deck' ? 'show it in Present' : 'play it'}. Right-click for more.`}
      >
        <Cover item={item} />
        <span className="tree-title">
          {item.name}
          {folder && <span className="tree-folder-hint">{folder}</span>}
        </span>
        <span className={`sl-detail ${playing ? 'playing' : ''}`}>{playing ? 'Playing' : detail}</span>
      </button>
    </li>
  )
}

function FolderNode({ folder, depth, library, forceOpen }: { folder: SlideFolder; depth: number; library: SlideLibrary; forceOpen: boolean }): ReactNode {
  const currentFolder = useSlides((s) => s.currentFolder)
  const collapsed = useSlides((s) => !!s.collapsed[folder.id])
  const [dropping, setDropping] = useState(false)
  const children = library.folders.filter((f) => f.parentId === folder.id)
  const items = library.items.filter((i) => i.folderId === folder.id)
  const count = (id: string): number =>
    library.items.filter((i) => i.folderId === id).length + library.folders.filter((f) => f.parentId === id).reduce((n, f) => n + count(f.id), 0)
  const open = forceOpen || !collapsed
  const store = useSlides.getState()

  const onDrop = (e: DragEvent): void => {
    setDropping(false)
    const itemId = e.dataTransfer.getData(SLIDE_ITEM_MIME)
    const folderId = e.dataTransfer.getData(SLIDE_FOLDER_MIME)
    if (!itemId && !folderId && !hasFiles(e)) return
    e.preventDefault()
    e.stopPropagation()
    if (itemId) void store.moveItem(itemId, folder.id)
    else if (folderId && folderId !== folder.id) void store.moveFolder(folderId, folder.id)
    else if (hasFiles(e)) void store.importFiles(filePaths(e), folder.id)
  }

  return (
    <li>
      <button
        className={`tree-folder ${dropping ? 'drop' : ''} ${currentFolder === folder.id ? 'current' : ''}`}
        style={{ paddingLeft: 10 + depth * 14 }}
        onClick={(e) => {
          // The arrow folds; a click on the name picks the folder (new things go there) and opens it.
          const onCaret = (e.target as HTMLElement).closest('.tree-caret')
          if (onCaret || (currentFolder === folder.id && open)) store.setCollapsed(folder.id, open)
          else store.setCollapsed(folder.id, false)
          store.setCurrentFolder(folder.id)
        }}
        aria-expanded={open}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(SLIDE_FOLDER_MIME, folder.id)
          e.dataTransfer.effectAllowed = 'move'
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          store.setCurrentFolder(folder.id)
          openMenuAt(e, folderMenu(folder, library))
        }}
        onDragOver={(e) => {
          const types = e.dataTransfer.types
          if (types.includes(SLIDE_ITEM_MIME) || types.includes(SLIDE_FOLDER_MIME) || hasFiles(e)) {
            e.preventDefault()
            e.stopPropagation()
            setDropping(true)
          }
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
        title={`${folder.name}\nRight-click for more. Drag files or slides here.`}
      >
        <span className={`tree-caret ${open ? 'open' : ''}`}>
          <Icon name="chevron-right" size={12} />
        </span>
        <Icon name="folder" size={14} />
        <span className="tree-folder-name">{folder.name}</span>
        <span className="tree-count">{count(folder.id) || ''}</span>
      </button>
      {open && (
        <ul>
          {children.map((f) => (
            <FolderNode key={f.id} folder={f} depth={depth + 1} library={library} forceOpen={forceOpen} />
          ))}
          {items.map((item) => (
            <ItemRow key={item.id} item={item} depth={depth + 1} />
          ))}
          {children.length === 0 && items.length === 0 && (
            <li className="sl-empty-folder" style={{ paddingLeft: 38 + depth * 14 }}>
              Empty
            </li>
          )}
        </ul>
      )}
    </li>
  )
}

/**
 * The Slides library: folders the operator makes, with decks of slides and
 * audio tracks inside. Search finds folders and files by name.
 */
export function SlidesLibrary(): ReactNode {
  const library = useSlides((s) => s.library)
  const busy = useSlides((s) => s.busy)
  const store = useSlides.getState()
  const [query, setQuery] = useState('')
  const [dropping, setDropping] = useState(false)
  const searching = queryWords(query).length > 0
  const results = useMemo(() => (library && searching ? searchSlideLibrary(library, query) : null), [library, query, searching])

  if (!library) return <div className="panel-empty">Loading…</div>
  const folderIds = new Set(library.folders.map((f) => f.id))
  const roots = library.folders.filter((f) => f.parentId === null || !folderIds.has(f.parentId))
  const loose = library.items.filter((i) => !i.folderId || !folderIds.has(i.folderId))
  const empty = library.folders.length === 0 && library.items.length === 0

  return (
    <section
      className={`panel library sl-library ${dropping ? 'dropping' : ''}`}
      aria-label="Slides library"
      onDragOver={(e) => {
        const types = e.dataTransfer.types
        if (hasFiles(e) || types.includes(SLIDE_ITEM_MIME) || types.includes(SLIDE_FOLDER_MIME)) {
          e.preventDefault()
          setDropping(hasFiles(e))
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false)
      }}
      onDrop={(e) => {
        setDropping(false)
        e.preventDefault()
        // Dropped on the library itself, not on a folder: to the top level.
        const itemId = e.dataTransfer.getData(SLIDE_ITEM_MIME)
        const folderId = e.dataTransfer.getData(SLIDE_FOLDER_MIME)
        if (itemId) void store.moveItem(itemId, null)
        else if (folderId) void store.moveFolder(folderId, null)
        else if (hasFiles(e)) void store.importFiles(filePaths(e), null)
      }}
      onClick={(e) => {
        // A click on empty space means "the top level" for new things.
        if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('tree')) store.setCurrentFolder(null)
      }}
    >
      <div className="panel-head">
        <h2>Library</h2>
        <div className="library-head-actions">
          <button
            className="icon-button"
            title="Import PowerPoint (.pptx) or audio files"
            aria-label="Import PowerPoint or audio"
            onClick={() => void store.importFiles()}
          >
            <Icon name="import" size={15} />
          </button>
        </div>
      </div>
      <div className="sl-actions">
        <button className="secondary small" onClick={() => void store.newFolder(null)} title="Make a folder to keep slides and audio organised">
          <Icon name="folder-add" size={14} />
          New folder
        </button>
        <button className="secondary small" onClick={() => void store.newDeck()} title="Make new slides with text and pictures">
          <Icon name="add" size={14} />
          New slides
        </button>
      </div>
      <div className="search">
        <input
          type="search"
          placeholder="Search folders and files"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search folders and files"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results?.items[0]) void store.open(results.items[0].id)
          }}
        />
      </div>
      <ul className="tree">
        {results ? (
          <>
            {results.folders.length > 0 && <li className="sl-group">Folders</li>}
            {results.folders.map((f) => (
              <FolderNode key={f.id} folder={f} depth={0} library={library} forceOpen />
            ))}
            {results.items.length > 0 && <li className="sl-group">Files</li>}
            {results.items.map((item) => (
              <ItemRow key={item.id} item={item} depth={0} folder={folderPath(library.folders, item.folderId) || undefined} />
            ))}
          </>
        ) : (
          <>
            {roots.map((f) => (
              <FolderNode key={f.id} folder={f} depth={0} library={library} forceOpen={false} />
            ))}
            {loose.map((item) => (
              <ItemRow key={item.id} item={item} depth={0} />
            ))}
          </>
        )}
      </ul>
      {results && results.folders.length === 0 && results.items.length === 0 && <p className="panel-note">No folder or file is called “{query}”.</p>}
      {empty && !searching && (
        <div className="sl-library-empty">
          <p>Nothing here yet.</p>
          <p>Make folders for the slides you use, e.g. Monthly verse, Prayer or Bible reading, then make slides or import PowerPoint files and audio into them.</p>
        </div>
      )}
      {busy && <div className="sl-busy">{busy}</div>}
      {dropping && <div className="drop-hint">Drop PowerPoint or audio files to import them</div>}
    </section>
  )
}
