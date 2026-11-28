import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { stripChords } from '@shared/chordpro'
import { IMPORT_EXTENSIONS, IMPORT_FORMATS, parsedToSong, parsePastedText, parseSongFile, type ParsedSong } from '@shared/formats'
import { SECTION_STYLES, sectionColour, sectionLabel } from '@shared/sections'
import { decodeText, fold, LANGUAGES } from '@shared/text'
import type { Folder } from '@shared/types'
import { toast } from '../../components/Dialogs'
import { newId, useEditor } from '../../editorStore'
import { useApp } from '../../store'

interface Entry {
  key: string
  fileName: string
  parsed: ParsedSong | null
  error: string
  include: boolean
}

type DuplicatePolicy = 'skip' | 'copy' | 'replace'

const MAX_FILE = 4 * 1024 * 1024

function wanted(file: File): boolean {
  const ext = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase()
  // OpenSong files usually have no extension.
  return file.size > 0 && file.size < MAX_FILE && (!ext || IMPORT_EXTENSIONS.includes(ext))
}

async function readEntry(file: File): Promise<Entry> {
  const key = `${file.name}:${file.size}:${file.lastModified}:${Math.random()}`
  try {
    const text = decodeText(new Uint8Array(await file.arrayBuffer()))
    const parsed = parseSongFile(file.name, text)
    return { key, fileName: file.name, parsed, error: parsed.sections.length ? '' : 'No lyrics found', include: parsed.sections.length > 0 }
  } catch (error) {
    return { key, fileName: file.name, parsed: null, error: (error as Error).message, include: false }
  }
}

function orderText(song: ParsedSong): string {
  return song.order
    .map((i) => {
      const s = song.sections[i]
      return s ? s.label || `${SECTION_STYLES[s.type].short}${s.number ?? ''}` : ''
    })
    .join(' ')
}

function SongDetails({ song }: { song: ParsedSong }): ReactNode {
  return (
    <div className="import-details">
      <p className="muted">
        {[song.authors, song.defaultKey && `Key ${song.defaultKey}`, song.ccliNumber && `CCLI ${song.ccliNumber}`, `Order: ${orderText(song)}`]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {song.sections.map((s, i) => (
        <div key={i} className="import-section" style={{ borderLeftColor: sectionColour(s.type) }}>
          <strong>{s.label || sectionLabel(s.type, s.number)}</strong>
          <span>{s.body.split('\n').slice(0, 2).map(stripChords).join(' / ')}</span>
        </div>
      ))}
      {song.warnings.map((w) => (
        <p key={w} className="import-warning">
          {w}
        </p>
      ))}
    </div>
  )
}

function languageFolder(folders: Folder[], language: string): string | null {
  const name = LANGUAGES.find((l) => l.code === language)?.name
  if (!name) return null
  return folders.find((f) => fold(f.name) === fold(name))?.id ?? null
}

/** Review songs read from files (or pasted) before they are added to the library. */
export function ImportDialog(): ReactNode {
  const request = useApp((s) => s.importRequest)
  const close = useApp((s) => s.closeImport)
  const library = useApp((s) => s.library)
  const [entries, setEntries] = useState<Entry[]>([])
  const [reading, setReading] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [folderId, setFolderId] = useState<string>('')
  const [byLanguage, setByLanguage] = useState(true)
  const [policy, setPolicy] = useState<DuplicatePolicy>('skip')
  const [paste, setPaste] = useState('')
  const [pasteMode, setPasteMode] = useState(false)
  const [pasteTitle, setPasteTitle] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const filesInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)

  const folders = library?.folders ?? []
  const root = folders.find((f) => f.parentId === null)?.id ?? ''
  const titles = useMemo(() => new Map((library?.songs ?? []).map((s) => [fold(s.title.trim()), s.id])), [library])

  const addFiles = async (files: File[]): Promise<void> => {
    const usable = files.filter(wanted)
    if (files.length && !usable.length) toast('None of those files look like songs.')
    setReading(true)
    const read = await Promise.all(usable.map(readEntry))
    setEntries((old) => [...old, ...read])
    setReading(false)
  }

  useEffect(() => {
    if (!request) return
    setEntries([])
    setExpanded(null)
    setPaste('')
    setPasteMode(request.paste)
    setFolderId(request.folderId ?? root)
    setByLanguage(!request.folderId)
    if (request.files.length) void addFiles(request.files)
    setPasteTitle(null)
    // Only when a new import starts.
  }, [request])

  const parsedPaste = useMemo(() => (paste.trim() ? parsePastedText(paste) : null), [paste])
  const pasted = parsedPaste ? { ...parsedPaste, title: pasteTitle ?? parsedPaste.title } : null

  if (!request) return null

  const targetFolder = (song: ParsedSong): string => (byLanguage ? languageFolder(folders, song.language) : null) ?? folderId ?? root
  const duplicateOf = (song: ParsedSong): string | undefined => titles.get(fold(song.title.trim()))
  const included = entries.filter((e) => e.include && e.parsed)
  const toImport = included.filter((e) => policy !== 'skip' || !duplicateOf(e.parsed!))
  const duplicates = included.filter((e) => duplicateOf(e.parsed!)).length

  const patch = (key: string, change: Partial<Entry> | ((e: Entry) => Partial<Entry>)): void =>
    setEntries((all) => all.map((e) => (e.key === key ? { ...e, ...(typeof change === 'function' ? change(e) : change) } : e)))

  const runImport = async (songs: ParsedSong[]): Promise<void> => {
    setBusy(true)
    try {
      const list = songs.map((parsed) => {
        const song = parsedToSong(parsed, targetFolder(parsed), newId)
        const existing = duplicateOf(parsed)
        if (existing && policy === 'replace') song.id = existing
        if (existing && policy === 'copy') song.title = `${song.title} (imported)`
        return song
      })
      const ids = await window.api.importSongs(list)
      const app = useApp.getState()
      await app.refreshLibrary()
      toast(ids.length === 1 ? `Imported “${list[0].title}”` : `Imported ${ids.length} songs`)
      close()
      if (ids.length === 1) {
        if (app.mode === 'songs') app.openEditor(ids[0], 'lyrics')
        else void app.selectSong(ids[0])
      }
    } catch (error) {
      toast(`Import failed: ${(error as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}>
      <div className="dialog import-dialog" role="dialog" aria-modal="true" aria-label="Import songs">
        <header className="import-head">
          <h2>Import songs</h2>
          <div className="segmented">
            <button className={!pasteMode ? 'on' : ''} onClick={() => setPasteMode(false)}>
              From files
            </button>
            <button className={pasteMode ? 'on' : ''} onClick={() => setPasteMode(true)}>
              Paste lyrics
            </button>
          </div>
        </header>

        {pasteMode ? (
          <div className="import-paste">
            <textarea
              autoFocus
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              spellCheck={false}
              placeholder={
                'Paste lyrics from a website or document. The first line can be the title.\n\nVerse 1\nFirst line\n...\n\nChorus\n...'
              }
            />
            <div className="import-paste-preview">
              {pasted ? (
                <>
                  <label className="field">
                    <span>Title</span>
                    <input value={pasted.title} onChange={(e) => setPasteTitle(e.target.value)} />
                  </label>
                  <SongDetails song={pasted} />
                </>
              ) : (
                <p className="hint">
                  Section names like Verse 1, Chorus, Refren, Strofa 2, Versszak or Refrén are recognised. Chords written on
                  their own line above the words are moved into place. Without names, a part that repeats becomes the Chorus.
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            <div
              className="import-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void addFiles([...e.dataTransfer.files])
              }}
            >
              <p>Drop song files here, or</p>
              <button className="secondary" onClick={() => filesInput.current?.click()}>
                Choose files…
              </button>
              <button className="secondary" onClick={() => folderInput.current?.click()}>
                Choose a whole folder…
              </button>
              <input
                ref={filesInput}
                type="file"
                multiple
                hidden
                accept={IMPORT_EXTENSIONS.map((e) => `.${e}`).join(',') + ',*'}
                onChange={(e) => {
                  void addFiles([...(e.target.files ?? [])])
                  e.target.value = ''
                }}
              />
              <input
                ref={folderInput}
                type="file"
                hidden
                {...{ webkitdirectory: '' }}
                onChange={(e) => {
                  void addFiles([...(e.target.files ?? [])])
                  e.target.value = ''
                }}
              />
              <details className="formats">
                <summary>Which formats work?</summary>
                <ul>
                  {IMPORT_FORMATS.map((f) => (
                    <li key={f.name}>
                      <strong>{f.name}</strong>: {f.detail}
                    </li>
                  ))}
                </ul>
                <p className="muted">
                  Files saved by older Windows programs in the Central European code page are read correctly, so ő, ű, ă,
                  ș and ț come through.
                </p>
              </details>
            </div>

            {reading && <p className="hint">Reading files…</p>}
            {entries.length > 0 && (
              <div className="import-list">
                <div className="import-list-head">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={entries.every((e) => e.include || !e.parsed)}
                      onChange={(e) => setEntries((all) => all.map((x) => ({ ...x, include: !!x.parsed && x.parsed.sections.length > 0 && e.target.checked })))}
                    />
                    {entries.filter((e) => e.parsed).length} songs found
                    {entries.some((e) => e.error && !e.parsed) && `, ${entries.filter((e) => !e.parsed).length} could not be read`}
                  </label>
                </div>
                <ul>
                  {entries.map((entry) => {
                    const song = entry.parsed
                    const dup = song ? duplicateOf(song) : undefined
                    return (
                      <li key={entry.key} className={`import-row ${entry.error && !song ? 'failed' : ''}`}>
                        <div className="import-row-main">
                          <input
                            type="checkbox"
                            disabled={!song}
                            checked={entry.include}
                            onChange={(e) => patch(entry.key, { include: e.target.checked })}
                            aria-label={`Import ${song?.title ?? entry.fileName}`}
                          />
                          {song ? (
                            <input
                              className="import-title"
                              value={song.title}
                              onChange={(e) => patch(entry.key, (x) => ({ parsed: { ...x.parsed!, title: e.target.value } }))}
                              aria-label="Title"
                            />
                          ) : (
                            <span className="import-title">{entry.fileName}</span>
                          )}
                          {song && (
                            <select
                              value={song.language}
                              onChange={(e) => patch(entry.key, (x) => ({ parsed: { ...x.parsed!, language: e.target.value } }))}
                              aria-label="Language"
                            >
                              {LANGUAGES.map((l) => (
                                <option key={l.code} value={l.code}>
                                  {l.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <span className="import-format">{song ? `${song.format} · ${song.sections.length} sections` : ''}</span>
                          {dup && <span className="badge">Already in library</span>}
                          {song?.warnings.length ? <span className="badge warn">Check</span> : null}
                          {song && (
                            <button className="link-button" onClick={() => setExpanded(expanded === entry.key ? null : entry.key)}>
                              {expanded === entry.key ? 'Hide' : 'Preview'}
                            </button>
                          )}
                        </div>
                        {entry.error && <p className="import-error">{entry.error}</p>}
                        {song && expanded === entry.key && <SongDetails song={song} />}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </>
        )}

        <div className="import-options">
          <label className="inline-field">
            <span>Folder</span>
            <select value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.parentId ? '— ' : ''}
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="check" title="Hungarian songs go to a folder called Hungarian, and so on, when such folders exist">
            <input type="checkbox" checked={byLanguage} onChange={(e) => setByLanguage(e.target.checked)} />
            Sort into language folders
          </label>
          {!pasteMode && duplicates > 0 && (
            <label className="inline-field">
              <span>{duplicates} already in library</span>
              <select value={policy} onChange={(e) => setPolicy(e.target.value as DuplicatePolicy)}>
                <option value="skip">Skip them</option>
                <option value="copy">Import as a copy</option>
                <option value="replace">Replace the library version</option>
              </select>
            </label>
          )}
        </div>

        <div className="dialog-actions">
          <button className="secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          {pasteMode ? (
            <>
              <button
                className="secondary"
                disabled={!pasted || pasted.sections.length === 0}
                onClick={() => {
                  if (!pasted) return
                  const song = parsedToSong(pasted, targetFolder(pasted), newId)
                  close()
                  useApp.getState().setMode('songs')
                  void useEditor
                    .getState()
                    .confirmLeave()
                    .then((ok) => {
                      if (ok) useEditor.getState().load(song, true)
                    })
                }}
              >
                Open in the editor
              </button>
              <button className="primary" disabled={!pasted || pasted.sections.length === 0 || busy} onClick={() => pasted && void runImport([pasted])}>
                Add to library
              </button>
            </>
          ) : (
            <button className="primary" disabled={toImport.length === 0 || busy} onClick={() => void runImport(toImport.map((e) => e.parsed!))}>
              {busy ? 'Importing…' : `Import ${toImport.length} ${toImport.length === 1 ? 'song' : 'songs'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
