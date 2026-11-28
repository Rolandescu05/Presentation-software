import { useEffect, useState, type ReactNode } from 'react'
import { mediaUrl } from '@shared/slides'
import type { MediaItem } from '@shared/types'
import { openMenuAt } from '../components/ContextMenu'
import { useMedia } from './mediaStore'
import './media.css'

export type MediaFilter = 'all' | 'video' | 'image'

/** A small still of a picture or video: videos show the frame at one second and never play here. */
export function MediaThumb({ item }: { item: Pick<MediaItem, 'file' | 'kind'> }): ReactNode {
  return item.kind === 'video' ? (
    <video className="media-thumb-img" src={`${mediaUrl(item.file)}#t=1`} preload="metadata" muted playsInline />
  ) : (
    <img className="media-thumb-img" src={mediaUrl(item.file)} alt="" loading="lazy" decoding="async" />
  )
}

interface MediaGridProps {
  /** The file that is picked (marked), if any. */
  selected: string | null
  /** The file that is on the screens now (marked live). */
  live?: string | null
  onPick(item: MediaItem): void
  /** Extra tiles before the media, e.g. "None". */
  leading?: ReactNode
  /** One row that scrolls sideways, for the Present tray. */
  strip?: boolean
  filter?: MediaFilter
  /** Only pictures, e.g. for a logo. */
  imagesOnly?: boolean
}

/**
 * The background library as a grid of tiles. Drop pictures or videos on it
 * to add them; right-click a tile to rename or remove it. Used by Present,
 * the song editor and the logo screen settings.
 */
export function MediaGrid({ selected, live = null, onPick, leading, strip = false, filter = 'all', imagesOnly = false }: MediaGridProps): ReactNode {
  const { items, loaded, load, addFiles, rename, remove } = useMedia()
  const [dropping, setDropping] = useState(false)
  useEffect(() => {
    if (!loaded) void load()
  }, [loaded, load])

  const shown = items.filter((m) => (imagesOnly ? m.kind === 'image' : filter === 'all' || m.kind === filter))

  return (
    <div
      className={`media-grid ${strip ? 'strip' : ''} ${dropping ? 'dropping' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDropping(false)
        void addFiles([...e.dataTransfer.files]).then((added) => {
          if (added.length === 1 && (!imagesOnly || added[0].kind === 'image')) onPick(added[0])
        })
      }}
    >
      {leading}
      {shown.map((item) => (
        <button
          key={item.file}
          className={`media-tile ${selected === item.file ? 'on' : ''} ${live === item.file ? 'live' : ''}`}
          onClick={() => onPick(item)}
          onContextMenu={(e) => {
            e.preventDefault()
            openMenuAt(e, [
              { label: 'Use', onSelect: () => onPick(item) },
              'divider',
              { label: 'Rename…', onSelect: () => void rename(item) },
              { label: 'Remove from backgrounds…', danger: true, onSelect: () => void remove(item) }
            ])
          }}
          title={item.name}
        >
          <span className="media-thumb">
            <MediaThumb item={item} />
            {item.kind === 'video' && <span className="media-badge">Video</span>}
            {live === item.file && <span className="media-badge live">Live</span>}
          </span>
          <span className="media-name">{item.name}</span>
        </button>
      ))}
      {loaded && shown.length === 0 && (
        <p className="media-empty">
          {imagesOnly ? 'No pictures yet.' : 'No backgrounds yet.'} Drop pictures or videos here, or press Add.
        </p>
      )}
    </div>
  )
}
