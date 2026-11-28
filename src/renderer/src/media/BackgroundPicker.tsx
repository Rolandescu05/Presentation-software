import { useState, type ReactNode } from 'react'
import type { SongBackground } from '@shared/types'
import { MediaGrid, type MediaFilter } from './MediaGrid'
import { useMedia } from './mediaStore'

export const SWATCHES = ['#000000', '#0e1420', '#1d2a3a', '#14261f', '#2b1a2e', '#3a2414', '#f5efe4']
export const GRADIENTS: [string, string][] = [
  ['#1d2a3a', '#06080c'],
  ['#20334a', '#0b1a14'],
  ['#3a1f3d', '#0c0a14'],
  ['#4a2c12', '#120a05'],
  ['#0f3b4a', '#020a10']
]

type Kind = 'default' | 'colour' | 'gradient' | 'media'

/** How dark the veil starts for a new picture or video: enough for white text to read. */
export const DEFAULT_DIM = 0.35

interface BackgroundPickerProps {
  value: SongBackground | null
  /** key groups quick changes (dragging a slider) into one undo step where the caller keeps history. */
  onChange(bg: SongBackground | null, key?: string): void
  /** Name of the "no background of its own" choice. */
  defaultLabel?: string
}

/**
 * Pick a background: the default, a colour, a gradient, or a picture or video
 * from the library, with a darken slider. Reused wherever a background is
 * chosen (song look, logo screen, and later song themes).
 */
export function BackgroundPicker({ value, onChange, defaultLabel = 'Default' }: BackgroundPickerProps): ReactNode {
  const isMedia = value?.kind === 'image' || value?.kind === 'video'
  // The tab follows the value (undo, paste look); "Pictures and videos" can be open before a file is picked.
  const [browsing, setBrowsing] = useState(false)
  const tab: Kind = value === null ? (browsing ? 'media' : 'default') : isMedia ? 'media' : value.kind === 'colour' ? 'colour' : 'gradient'
  const [filter, setFilter] = useState<MediaFilter>('all')
  const addFromDialog = useMedia((s) => s.addFromDialog)
  const busy = useMedia((s) => s.busy)

  const choose = (k: Kind): void => {
    setBrowsing(k === 'media')
    if (k === 'media') {
      if (!isMedia) onChange(null)
    } else if (k === 'default') onChange(null)
    else if (k === 'colour') onChange({ kind: 'colour', colour: value?.kind === 'gradient' ? value.from : '#0e1420' })
    else if (k === 'gradient') onChange({ kind: 'gradient', from: GRADIENTS[0][0], to: GRADIENTS[0][1] })
  }

  return (
    <div className="bg-picker">
      <div className="segmented">
        {(['default', 'colour', 'gradient', 'media'] as Kind[]).map((k) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => choose(k)}>
            {k === 'default' ? defaultLabel : k === 'colour' ? 'Colour' : k === 'gradient' ? 'Gradient' : 'Pictures and videos'}
          </button>
        ))}
      </div>

      {tab === 'colour' && value?.kind === 'colour' && (
        <div className="setting-row">
          {SWATCHES.map((c) => (
            <button key={c} className={`swatch ${value.colour === c ? 'on' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => onChange({ kind: 'colour', colour: c })} />
          ))}
          <input type="color" value={value.colour} onChange={(e) => onChange({ kind: 'colour', colour: e.target.value }, 'bg')} aria-label="Custom colour" />
        </div>
      )}

      {tab === 'gradient' && value?.kind === 'gradient' && (
        <div className="setting-row">
          {GRADIENTS.map(([from, to]) => (
            <button
              key={from + to}
              className={`swatch ${value.from === from && value.to === to ? 'on' : ''}`}
              style={{ background: `linear-gradient(180deg, ${from}, ${to})` }}
              aria-label="Gradient preset"
              onClick={() => onChange({ kind: 'gradient', from, to })}
            />
          ))}
          <label className="inline-field">
            <span>Top</span>
            <input type="color" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value }, 'bg')} />
          </label>
          <label className="inline-field">
            <span>Bottom</span>
            <input type="color" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value }, 'bg')} />
          </label>
        </div>
      )}

      {tab === 'media' && (
        <>
          <div className="setting-row">
            <div className="segmented small">
              {(['all', 'video', 'image'] as MediaFilter[]).map((f) => (
                <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'video' ? 'Videos' : 'Pictures'}
                </button>
              ))}
            </div>
            <button className="secondary" disabled={busy} onClick={() => void addFromDialog()}>
              {busy ? 'Adding…' : 'Add pictures or videos…'}
            </button>
          </div>
          <MediaGrid
            selected={isMedia ? value.file : null}
            filter={filter}
            onPick={(item) => onChange({ kind: item.kind, file: item.file, dim: isMedia ? value.dim : DEFAULT_DIM })}
          />
          {isMedia && (
            <div className="setting-row">
              <label className="inline-field grow">
                <span>Darken</span>
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={value.dim}
                  onChange={(e) => onChange({ ...value, dim: Number(e.target.value) }, 'dim')}
                />
                <span className="muted">{Math.round(value.dim * 100)}%</span>
              </label>
            </div>
          )}
          <p className="hint">Files are copied into the library, so the originals can be moved. Videos loop without sound.</p>
        </>
      )}
    </div>
  )
}
