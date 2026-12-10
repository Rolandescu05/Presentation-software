import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { queryWords, SEARCH_FIELDS, searchSongs, type SearchField } from '@shared/search'
import { refText } from '@shared/songbooks'
import { fold } from '@shared/text'
import { agoShort, LIBRARY_SORTS, longDate, lastUsedText, sortByUse, type LibrarySort } from '@shared/usage'
import type { Folder, LibrarySong } from '@shared/types'
import { openMenuAt } from '../components/ContextMenu'
import { Icon } from '../components/Icon'
import { addMenu, folderMenu, songMenu } from '../songActions'
import { useApp } from '../store'

export { fold }

/** Dragging a song carries its id: onto a folder to move it, onto the service to add it. */
export const SONG_MIME = 'application/x-vespers-song'

interface TreeProps {
  folders: Folder[]
  songs: LibrarySong[]
  depth: number
  activeId: string | null
  searching: boolean
  onOpen(id: string): void
}

function hasFiles(e: DragEvent): boolean {
  return e.dataTransfer.types.includes('Files')
}

function usageTitle(song: LibrarySong): string {
  if (!song.lastUsed) return 'Never used live'
  const times = song.usesThisYear === 1 ? 'once' : `${song.usesThisYear} times`
  return `${lastUsedText(song.lastUsed)}, on ${longDate(song.lastUsed)}. Used ${times} in the last 12 months.`
}

function songTooltip(song: LibrarySong): string {
  const lines = [usageTitle(song)]
  if (song.refs.length) lines.unshift(song.refs.map(refText).join(', '))
  if (song.reviewNote) lines.push(`Check against the book: ${song.reviewNote.split('\n').join('; ')}`)
  return `${lines.join('\n')}\nRight-click for editing and more`
}

/** In a songbook's folder, songs go in book order rather than by title. */
function inBookOrder(songs: LibrarySong[]): LibrarySong[] {
  const code = songs[0]?.refs[0]?.code
  if (!code || !songs.every((s) => s.refs.some((r) => r.code === code))) return songs
  const num = (s: LibrarySong): string => s.refs.find((r) => r.code === code)!.number
  return [...songs].sort((a, b) => num(a).localeCompare(num(b), undefined, { numeric: true }))
}

function SongRow(props: { song: LibrarySong; depth: number; activeId: string | null; onOpen(id: string): void; folder?: string }): ReactNode {
  const { song, depth, activeId, onOpen, folder } = props
  const liveId = useApp((s) => s.liveItem?.id)
  return (
    <li>
      <button
        className={`tree-item ${activeId === song.id ? 'selected' : ''} ${liveId === song.id ? 'live' : ''}`}
        style={{ paddingLeft: 24 + depth * 14 }}
        onClick={() => onOpen(song.id)}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(SONG_MIME, song.id)
          e.dataTransfer.effectAllowed = 'copyMove'
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          openMenuAt(e, songMenu(song))
        }}
        onKeyDown={(e) => {
          if (e.key === 'F2') useApp.getState().openEditor(song.id, 'details')
        }}
        title={songTooltip(song)}
      >
        <Icon name="song" size={13} />
        {song.refs[0] && <span className="tree-ref">{refText(song.refs[0])}</span>}
        <span className="tree-title">
          {song.title}
          {folder && <span className="tree-folder-hint">{folder}</span>}
        </span>
        {song.reviewNote && <span className="badge warn tree-check">Check</span>}
        {/* A book number already says where the song is from; the title needs the room. */}
        {song.language && !song.refs[0] && <span className="tree-lang">{song.language.toUpperCase()}</span>}
        <span className={`tree-used ${song.lastUsed ? '' : 'never'}`}>{song.lastUsed ? agoShort(song.lastUsed) : '–'}</span>
      </button>
    </li>
  )
}

const FIELD_KEY = 'vespers.librarySearchField'
const SORT_KEY = 'vespers.librarySort'

function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key) as T | null
    return value && allowed.includes(value) ? value : fallback
  } catch {
    return fallback
  }
}

function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not saved; the choice still applies until the app closes.
  }
}

function FolderNode({ folder, ...props }: TreeProps & { folder: Folder }): ReactNode {
  const { folders, songs, depth, activeId, searching, onOpen } = props
  const refreshLibrary = useApp((s) => s.refreshLibrary)
  const openImport = useApp((s) => s.openImport)
  const [collapsed, setCollapsed] = useState(false)
  const [dropping, setDropping] = useState(false)
  const children = folders.filter((f) => f.parentId === folder.id)
  const items = inBookOrder(songs.filter((s) => s.folderId === folder.id))
  const count = (id: string): number =>
    songs.filter((s) => s.folderId === id).length + folders.filter((f) => f.parentId === id).reduce((n, f) => n + count(f.id), 0)
  if (searching && count(folder.id) === 0) return null
  const open = !collapsed || searching

  const onDrop = (e: DragEvent): void => {
    setDropping(false)
    const songId = e.dataTransfer.getData(SONG_MIME)
    if (songId) {
      e.preventDefault()
      e.stopPropagation()
      void window.api.moveSong(songId, folder.id).then(refreshLibrary)
    } else if (hasFiles(e)) {
      e.preventDefault()
      e.stopPropagation()
      openImport({ folderId: folder.id, files: [...e.dataTransfer.files] })
    }
  }

  return (
    <li>
      <button
        className={`tree-folder ${dropping ? 'drop' : ''}`}
        style={{ paddingLeft: 10 + depth * 14 }}
        onClick={() => setCollapsed(!collapsed)}
        aria-expanded={open}
        onContextMenu={(e) => {
          e.preventDefault()
          openMenuAt(e, folderMenu(folder))
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(SONG_MIME) || hasFiles(e)) {
            e.preventDefault()
            setDropping(true)
          }
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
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
            <FolderNode key={f.id} {...props} folder={f} depth={depth + 1} />
          ))}
          {items.map((song) => (
            <SongRow key={song.id} song={song} depth={depth} activeId={activeId} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </li>
  )
}

/**
 * The song library: folders and songs. Right-click a song or folder for every
 * action; drag songs onto folders to move them, or drop song files to import.
 */
export function LibraryPanel({ onOpen, activeId }: { onOpen(id: string): void; activeId: string | null }): ReactNode {
  const library = useApp((s) => s.library)
  const openImport = useApp((s) => s.openImport)
  const [query, setQuery] = useState('')
  const [field, setField] = useState<SearchField>(() => readPref(FIELD_KEY, ['all', 'title', 'lyrics'], 'all'))
  const [sort, setSort] = useState<LibrarySort>(() => readPref(SORT_KEY, ['folders', 'recent', 'longest'], 'folders'))
  const [dropping, setDropping] = useState(false)
  const searching = queryWords(query).length > 0
  const songs = useMemo(() => {
    if (!library) return []
    if (searching) return searchSongs(library.songs, query, field)
    return sort === 'folders' ? library.songs : sortByUse(library.songs, sort)
  }, [library, query, searching, field, sort])

  if (!library) return <div className="panel-empty">Loading library…</div>
  const folderIds = new Set(library.folders.map((f) => f.id))
  const folderName = new Map(library.folders.map((f) => [f.id, f.name]))
  const roots = library.folders.filter((f) => f.parentId === null)
  const loose = songs.filter((s) => !s.folderId || !folderIds.has(s.folderId))
  // Search results and use order are one list, best match or latest first; otherwise the folder tree.
  const flat = searching || sort !== 'folders'
  const placeholder = field === 'title' ? 'Search titles or DN5 113' : field === 'lyrics' ? 'Search lyrics' : 'Search titles, lyrics or DN5 113'

  return (
    <section
      className={`panel library ${dropping ? 'dropping' : ''}`}
      aria-label="Library"
      onDragOver={(e) => {
        if (hasFiles(e)) {
          e.preventDefault()
          setDropping(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false)
      }}
      onDrop={(e) => {
        setDropping(false)
        if (!hasFiles(e)) return
        e.preventDefault()
        openImport({ files: [...e.dataTransfer.files] })
      }}
    >
      <div className="panel-head">
        <h2>Library</h2>
        <div className="library-head-actions">
          <select
            className="library-sort"
            value={sort}
            aria-label="Order of the library"
            title={searching ? 'Search results are listed best match first' : 'Order of the library'}
            disabled={searching}
            onChange={(e) => {
              setSort(e.target.value as LibrarySort)
              writePref(SORT_KEY, e.target.value)
            }}
          >
            {LIBRARY_SORTS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            title="New song, import, new folder"
            aria-label="Add songs"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              openMenuAt({ clientX: rect.left, clientY: rect.bottom + 4, currentTarget: e.currentTarget }, addMenu())
            }}
          >
            +
          </button>
        </div>
      </div>
      <div className="search">
        <input
          type="search"
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search songs"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && songs[0]) onOpen(songs[0].id)
          }}
        />
        <div className="search-options">
          <div className="segmented small" role="radiogroup" aria-label="Search in">
            {SEARCH_FIELDS.map((f) => (
              <button
                key={f.id}
                role="radio"
                aria-checked={field === f.id}
                className={field === f.id ? 'on' : ''}
                title={f.hint}
                onClick={() => {
                  setField(f.id)
                  writePref(FIELD_KEY, f.id)
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ul className="tree">
        {flat
          ? songs.map((song) => (
              <SongRow
                key={song.id}
                song={song}
                depth={-1}
                activeId={activeId}
                onOpen={onOpen}
                folder={song.folderId ? folderName.get(song.folderId) : undefined}
              />
            ))
          : roots.map((f) => (
              <FolderNode
                key={f.id}
                folder={f}
                folders={library.folders}
                songs={songs}
                depth={0}
                activeId={activeId}
                searching={false}
                onOpen={onOpen}
              />
            ))}
        {!flat && loose.map((song) => <SongRow key={song.id} song={song} depth={-1} activeId={activeId} onOpen={onOpen} />)}
      </ul>
      {songs.length === 0 && searching && (
        <p className="panel-note">
          No songs match “{query}”{field === 'all' ? '' : ` in the ${field === 'title' ? 'titles' : 'lyrics'}`}.
          {field !== 'all' && (
            <>
              {' '}
              <button className="link-button" onClick={() => setField('all')}>
                Search everything
              </button>
            </>
          )}
        </p>
      )}
      {dropping && <div className="drop-hint">Drop song files to import them</div>}
    </section>
  )
}
