import { useState, type ReactNode } from 'react'
import { backgroundKey } from '@shared/look'
import type { SongBackground } from '@shared/types'
import { DEFAULT_DIM } from '../media/BackgroundPicker'
import { MediaGrid, type MediaFilter } from '../media/MediaGrid'
import { useMedia } from '../media/mediaStore'
import { useApp } from '../store'
import { Icon } from '../components/Icon'

function readOpen(): boolean {
  try {
    return localStorage.getItem('vespers.bgTray') !== 'closed'
  } catch {
    return true
  }
}

/**
 * The backgrounds under the slide grid in Present. Clicking one puts it
 * behind the text on the TVs at once, with a cross-fade. A song with its own
 * background still shows that one while it is live.
 */
export function BackgroundsTray(): ReactNode {
  const live = useApp((s) => s.live)
  const patch = useApp((s) => s.patch)
  const [open, setOpen] = useState(readOpen)
  const [filter, setFilter] = useState<MediaFilter>('all')
  const addFromDialog = useMedia((s) => s.addFromDialog)
  const busy = useMedia((s) => s.busy)
  const current = live.background
  const currentFile = current && (current.kind === 'image' || current.kind === 'video') ? current.file : null
  const songOwn = live.slide?.style?.background
  const overridden = !!songOwn && backgroundKey(songOwn) !== backgroundKey(current)

  const toggleOpen = (): void => {
    setOpen(!open)
    try {
      localStorage.setItem('vespers.bgTray', open ? 'closed' : 'open')
    } catch {
      // Not saved; it opens again next time.
    }
  }
  const set = (background: SongBackground | null): void => patch({ background, backgroundCleared: false })

  return (
    <section className={`bg-tray ${open ? '' : 'closed'}`} aria-label="Backgrounds">
      <div className="bg-tray-head">
        <button className="bg-tray-toggle" onClick={toggleOpen} aria-expanded={open}>
          <Icon name="chevron-down" size={14} className="chev" />
          <h2>Backgrounds</h2>
        </button>
        {overridden ? (
          <span className="bg-tray-note">The live song has its own background, so it shows that one. Yours comes back after the song.</span>
        ) : (
          <span className="bg-tray-note">Click to show behind the text. Drop pictures or videos here to add them.</span>
        )}
        <span className="bg-tray-spacer" />
        {open && (
          <>
            {currentFile && current && 'dim' in current && (
              <label className="bg-tray-dim">
                Darken
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={current.dim}
                  onChange={(e) => patch({ background: { ...current, dim: Number(e.target.value) } })}
                />
              </label>
            )}
            <div className="segmented small">
              {(['all', 'video', 'image'] as MediaFilter[]).map((f) => (
                <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'video' ? 'Videos' : 'Pictures'}
                </button>
              ))}
            </div>
            <button className="secondary" disabled={busy} onClick={() => void addFromDialog()}>
              {busy ? 'Adding…' : 'Add…'}
            </button>
          </>
        )}
      </div>
      {open && (
        <MediaGrid
          strip
          filter={filter}
          selected={currentFile}
          live={live.backgroundCleared ? null : currentFile}
          onPick={(item) => set({ kind: item.kind, file: item.file, dim: current && 'dim' in current ? current.dim : DEFAULT_DIM })}
          leading={
            <button className={`media-tile ${current === null ? 'on' : ''}`} onClick={() => set(null)} title="The theme's own background">
              <span className="media-thumb plain">Theme</span>
              <span className="media-name">No background</span>
            </button>
          }
        />
      )}
    </section>
  )
}
