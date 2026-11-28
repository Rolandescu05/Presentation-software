import { useMemo, useState, type ReactNode } from 'react'
import type { Folder, LibrarySong } from '@shared/types'
import { Icon } from '../components/Icon'
import { useApp } from '../store'

/** Accent-insensitive search, so "aldott" finds "Áldott" and "lumina" finds "Lumină". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function FolderNode({
  folder,
  folders,
  songs,
  depth
}: {
  folder: Folder
  folders: Folder[]
  songs: LibrarySong[]
  depth: number
}): ReactNode {
  const selectedId = useApp((s) => s.selected?.id)
  const liveId = useApp((s) => s.liveItem?.id)
  const selectSong = useApp((s) => s.selectSong)
  const children = folders.filter((f) => f.parentId === folder.id)
  const items = songs.filter((s) => s.folderId === folder.id)
  if (children.length === 0 && items.length === 0) return null
  return (
    <li>
      <div className="tree-folder" style={{ paddingLeft: 10 + depth * 14 }}>
        <Icon name="folder" size={16} />
        {folder.name}
      </div>
      <ul>
        {children.map((f) => (
          <FolderNode key={f.id} folder={f} folders={folders} songs={songs} depth={depth + 1} />
        ))}
        {items.map((song) => (
          <li key={song.id}>
            <button
              className={`tree-item ${selectedId === song.id ? 'selected' : ''} ${liveId === song.id ? 'live' : ''}`}
              style={{ paddingLeft: 24 + depth * 14 }}
              onClick={() => void selectSong(song.id)}
            >
              <Icon name="song" size={15} />
              <span className="tree-title">{song.title}</span>
              {song.language && <span className="tree-lang">{song.language.toUpperCase()}</span>}
            </button>
          </li>
        ))}
      </ul>
    </li>
  )
}

export function LibraryPanel(): ReactNode {
  const library = useApp((s) => s.library)
  const [query, setQuery] = useState('')
  const songs = useMemo(() => {
    if (!library) return []
    const q = fold(query.trim())
    return q ? library.songs.filter((s) => fold(s.title).includes(q)) : library.songs
  }, [library, query])

  if (!library) return <div className="panel-empty">Loading library…</div>
  const roots = library.folders.filter((f) => f.parentId === null)

  return (
    <section className="panel library" aria-label="Library">
      <div className="panel-head">
        <h2>Library</h2>
      </div>
      <div className="search">
        <input
          type="search"
          placeholder="Search songs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search songs"
        />
      </div>
      <ul className="tree">
        {roots.map((f) => (
          <FolderNode key={f.id} folder={f} folders={library.folders} songs={songs} depth={0} />
        ))}
      </ul>
      {songs.length === 0 && <p className="panel-note">No songs match “{query}”.</p>}
    </section>
  )
}
