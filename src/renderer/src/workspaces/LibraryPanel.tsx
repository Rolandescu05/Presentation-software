import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { fold } from '@shared/text'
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

function FolderNode({ folder, ...props }: TreeProps & { folder: Folder }): ReactNode {
  const { folders, songs, depth, activeId, searching, onOpen } = props
  const liveId = useApp((s) => s.liveItem?.id)
  const refreshLibrary = useApp((s) => s.refreshLibrary)
  const openImport = useApp((s) => s.openImport)
  const [collapsed, setCollapsed] = useState(false)
  const [dropping, setDropping] = useState(false)
  const children = folders.filter((f) => f.parentId === folder.id)
  const items = songs.filter((s) => s.folderId === folder.id)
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
        <span className={`tree-caret ${open ? 'open' : ''}`}>›</span>
        <Icon name="folder" size={16} />
        <span className="tree-folder-name">{folder.name}</span>
        <span className="tree-count">{count(folder.id) || ''}</span>
      </button>
      {open && (
        <ul>
          {children.map((f) => (
            <FolderNode key={f.id} {...props} folder={f} depth={depth + 1} />
          ))}
          {items.map((song) => (
            <li key={song.id}>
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
                title="Right-click for editing and more"
              >
                <Icon name="song" size={15} />
                <span className="tree-title">{song.title}</span>
                {song.language && <span className="tree-lang">{song.language.toUpperCase()}</span>}
              </button>
            </li>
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
  const [dropping, setDropping] = useState(false)
  const q = fold(query.trim())
  const songs = useMemo(() => {
    if (!library) return []
    if (!q) return library.songs
    // Title matches first, then lyric matches.
    const inTitle = library.songs.filter((s) => fold(s.title).includes(q))
    const inText = library.songs.filter((s) => !inTitle.includes(s) && s.search.includes(q))
    return [...inTitle, ...inText]
  }, [library, q])

  if (!library) return <div className="panel-empty">Loading library…</div>
  const folderIds = new Set(library.folders.map((f) => f.id))
  const roots = library.folders.filter((f) => f.parentId === null)
  const loose = songs.filter((s) => !s.folderId || !folderIds.has(s.folderId))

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
      <div className="search">
        <input
          type="search"
          placeholder="Search titles and lyrics"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search songs"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && songs[0]) onOpen(songs[0].id)
          }}
        />
      </div>
      <ul className="tree">
        {roots.map((f) => (
          <FolderNode
            key={f.id}
            folder={f}
            folders={library.folders}
            songs={songs}
            depth={0}
            activeId={activeId}
            searching={!!q}
            onOpen={onOpen}
          />
        ))}
        {loose.map((song) => (
          <li key={song.id}>
            <button
              className={`tree-item ${activeId === song.id ? 'selected' : ''}`}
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
            >
              <Icon name="song" size={15} />
              <span className="tree-title">{song.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {songs.length === 0 && q && <p className="panel-note">No songs match “{query}”.</p>}
      {dropping && <div className="drop-hint">Drop song files to import them</div>}
    </section>
  )
}
