import { useState, type ReactNode } from 'react'
import type { SongbookImportResult, SongbookSource } from '@shared/songbooks'
import { useApp } from '../../store'

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/**
 * Import whole printed songbooks (Gyülekezeti énekeskönyv, Dicsérem Neved…)
 * from a folder or zip of ChordPro files. Each file carries its book and number,
 * so the songs keep their numbers and can be found as "DN5 113" or "Gy 85".
 */
export function SongbookImportDialog(): ReactNode {
  const open = useApp((s) => s.songbookImportOpen)
  const setOpen = useApp((s) => s.setSongbookImportOpen)
  const [replace, setReplace] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SongbookImportResult | null>(null)
  if (!open) return null

  const close = (): void => {
    if (busy) return
    setOpen(false)
    setResult(null)
  }

  const run = async (source: SongbookSource): Promise<void> => {
    setBusy(true)
    try {
      const done = await window.api.importSongbook(source, replace)
      if (done) {
        setResult(done)
        await useApp.getState().refreshLibrary()
      }
    } finally {
      setBusy(false)
    }
  }

  const openSong = (songId: string): void => {
    setOpen(false)
    useApp.getState().openEditor(songId, 'lyrics')
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog import-dialog songbook-dialog" role="dialog" aria-modal="true" aria-label="Import songbook">
        <h2>Import songbook</h2>
        {!result ? (
          <>
            <p>
              Choose the folder (or zip) with the songbook’s ChordPro files. Every file says which book and number it is, so
              the songs keep their numbers: search <strong>DN5 113</strong> or <strong>Gy 85</strong> to find them.
            </p>
            <p className="hint">
              Each book gets its own folder in the library. If the folder also has review notes (review-GYE.txt and so on),
              the songs to check against the printed book are listed afterwards and marked <span className="badge warn">Check</span>{' '}
              in the library. Importing the same book again does not make copies.
            </p>
            <label className="check" title="Use this after the files were corrected">
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              Replace the words and chords of songs already imported (their look and folder are kept)
            </label>
            {busy && <p className="hint">Importing… a whole book takes a few seconds.</p>}
            <div className="dialog-actions">
              <button className="secondary" onClick={close} disabled={busy}>
                Cancel
              </button>
              <button className="secondary" onClick={() => void run('zip')} disabled={busy}>
                Choose a zip…
              </button>
              <button className="primary" onClick={() => void run('folder')} disabled={busy}>
                Choose a folder…
              </button>
            </div>
          </>
        ) : (
          <>
            {result.books.length > 0 ? (
              <ul className="songbook-summary">
                {result.books.map((b) => (
                  <li key={b.code}>
                    <strong>
                      {b.name} ({b.code})
                    </strong>
                    <span className="muted">
                      {[
                        b.added && `${count(b.added, 'song')} added`,
                        b.updated && `${count(b.updated, 'song')} updated`,
                        b.unchanged && `${count(b.unchanged, 'song')} already in the library`
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No songs were imported.</p>
            )}
            {result.flagged.length > 0 && (
              <div className="import-list">
                <div className="import-list-head">
                  <strong>{count(result.flagged.length, 'song')} to check against the printed book</strong>
                  <span className="muted"> · click one to open it</span>
                </div>
                <ul>
                  {result.flagged.map((f) => (
                    <li key={f.ref} className="import-row">
                      <button className="songbook-flag" onClick={() => openSong(f.songId)}>
                        <span className="songbook-ref">{f.ref}</span>
                        <span className="songbook-flag-title">{f.title}</span>
                        <span className="muted">{f.notes.join(' · ')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.errors.length > 0 && (
              <details className="formats" open={result.books.length === 0}>
                <summary>{count(result.errors.length, 'file')} could not be imported</summary>
                <ul>
                  {result.errors.map((e) => (
                    <li key={e} className="import-error">
                      {e}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="dialog-actions">
              <button className="secondary" onClick={() => setResult(null)}>
                Import another
              </button>
              <button className="primary" onClick={close}>
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
