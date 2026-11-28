import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  bookPick,
  changePick,
  pickFromKeys,
  pickOptions,
  pickToReference,
  samePick,
  type PickField,
  type VersePick
} from '@shared/bible/range'
import { formatRanges, referenceFromVerses } from '@shared/bible/reference'
import { MAX_PARALLEL, type Translation } from '@shared/bible/types'
import { AudienceSlide } from '../components/AudienceSlide'
import { Scaled } from '../components/Scaled'
import { addSelectionToService } from '../serviceStore'
import { useApp } from '../store'
import { MonitorPanel } from '../workspaces/MonitorPanel'
import { bookGroups, useBible } from './bible-store'
import { languageLabel, TranslationDialog } from './ImportDialog'
import './bible.css'

function TranslationList({ onEdit }: { onEdit(t: Translation): void }): ReactNode {
  const translations = useBible((s) => s.translations)
  const selected = useBible((s) => s.prefs.selected)
  const toggle = useBible((s) => s.toggleTranslation)
  return (
    <ul className="tr-list">
      {translations.map((t) => {
        const slot = selected.indexOf(t.id)
        return (
          <li key={t.id} className={slot >= 0 ? 'on' : ''}>
            <button
              className="tr-toggle"
              onClick={() => void toggle(t.id)}
              aria-pressed={slot >= 0}
              title={slot === 0 ? 'Main translation' : slot > 0 ? `Shown as number ${slot + 1}` : 'Show this translation'}
            >
              <span className="tr-slot">{slot >= 0 ? slot + 1 : ''}</span>
              <span className="tr-abbrev">{t.abbrev}</span>
              <span className="tr-name">{t.name}</span>
              <span className="tree-lang">{t.language.toUpperCase()}</span>
            </button>
            <button className="tr-edit" onClick={() => onEdit(t)} aria-label={`Edit ${t.name}`} title="Rename or remove">
              ⋯
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** The book list. Picking a book opens its first chapter; the From/To pickers do the rest. */
function BookNav(): ReactNode {
  const primary = useBible((s) => s.shown()[0])
  const reader = useBible((s) => s.reader)
  const openChapter = useBible((s) => s.openChapter)
  const groups = useMemo(() => bookGroups(primary), [primary])
  const list = useRef<HTMLDivElement>(null)

  // Keep the open book in view, for example after typing a reference.
  useEffect(() => {
    list.current?.querySelector('.tree-item.selected')?.scrollIntoView({ block: 'nearest' })
  }, [reader?.book])

  if (!primary) return null
  return (
    <div className="book-nav" ref={list}>
      {groups.map((g) => (
        <div key={g.label}>
          <div className="tree-folder">{g.label}</div>
          {g.books.map((b) => (
            <button
              key={b.osis}
              className={`tree-item ${reader?.book === b.osis ? 'selected' : ''}`}
              onClick={() => void openChapter(b.osis, 1)}
            >
              <span className="tree-title">{b.name}</span>
              <span className="tree-lang">{b.chapters}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

function NumberSelect({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: number
  options: number[]
  onChange(value: number): void
}): ReactNode {
  return (
    <label className="range-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * OpenLP-style passage picker: a book, then From chapter and verse, then To
 * chapter and verse. Every change selects the verses straight away, so long
 * chapters such as Psalm 119 need two dropdowns, not a wall of buttons. It
 * follows the reader, so typed references and clicked verses show up here too.
 */
function RangePicker(): ReactNode {
  const primary = useBible((s) => s.shown()[0])
  const reader = useBible((s) => s.reader)
  const selection = useBible((s) => s.selection)
  const verseCounts = useBible((s) => s.verseCounts)
  const openReference = useBible((s) => s.openReference)
  const bookName = useBible((s) => s.bookName)
  const groups = useMemo(() => bookGroups(primary), [primary])
  const [pick, setPick] = useState<VersePick | null>(null)
  const [counts, setCounts] = useState<{ key: string; counts: number[] } | null>(null)

  // Follow the reader: its selection, or the whole open chapter when nothing is selected.
  useEffect(() => {
    if (!reader) return
    const fromSelection = pickFromKeys(reader.book, selection)
    if (fromSelection) return setPick((p) => (samePick(p, fromSelection) ? p : fromSelection))
    const chapter = reader.chapters[0]
    const rows = reader.rows.filter((r) => r.chapter === chapter)
    const whole = {
      book: reader.book,
      fromChapter: chapter,
      fromVerse: rows[0]?.verse ?? 1,
      toChapter: chapter,
      toVerse: rows.at(-1)?.verse ?? 1
    }
    setPick((p) => (samePick(p, whole) ? p : whole))
  }, [reader, selection])

  const countKey = pick && primary ? `${primary.id}:${pick.book}` : ''
  useEffect(() => {
    if (!pick || !countKey) return
    let live = true
    void verseCounts(pick.book).then((c) => live && setCounts({ key: countKey, counts: c }))
    return () => {
      live = false
    }
  }, [countKey])

  if (!primary || !pick) return null
  const ready = counts?.key === countKey ? counts.counts : null
  const options = ready ? pickOptions(pick, ready) : null

  const apply = (next: VersePick): void => {
    setPick(next)
    void openReference(pickToReference(next))
  }
  const change = (field: PickField, value: number): void => {
    if (ready) apply(changePick(pick, field, value, ready))
  }
  const changeBook = async (book: string): Promise<void> => {
    apply(bookPick(book, await verseCounts(book)))
  }

  const label = formatRanges(pickToReference(pick).ranges, primary.language)
  const isSelected = (() => {
    const fromSel = reader ? pickFromKeys(reader.book, selection) : null
    return samePick(fromSel, pick)
  })()

  return (
    <div className="range-picker" aria-label="Choose verses">
      <label className="range-field range-book">
        <span>Book</span>
        <select value={pick.book} onChange={(e) => void changeBook(e.target.value)}>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.books.map((b) => (
                <option key={b.osis} value={b.osis}>
                  {b.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {options ? (
        <>
          <div className="range-row">
            <span className="range-label">From</span>
            <NumberSelect label="Chapter" value={pick.fromChapter} options={options.fromChapters} onChange={(v) => change('fromChapter', v)} />
            <NumberSelect label="Verse" value={pick.fromVerse} options={options.fromVerses} onChange={(v) => change('fromVerse', v)} />
          </div>
          <div className="range-row">
            <span className="range-label">To</span>
            <NumberSelect label="Chapter" value={pick.toChapter} options={options.toChapters} onChange={(v) => change('toChapter', v)} />
            <NumberSelect label="Verse" value={pick.toVerse} options={options.toVerses} onChange={(v) => change('toVerse', v)} />
          </div>
          <div className="range-foot">
            <span className="range-summary">
              {bookName(primary, pick.book)} {label}
            </span>
            <button className="secondary small" onClick={() => apply(pick)} disabled={isSelected} title="Select these verses">
              {isSelected ? 'Selected' : 'Select'}
            </button>
          </div>
        </>
      ) : (
        <p className="panel-note">Loading chapters…</p>
      )}
    </div>
  )
}

function ReferenceBar(): ReactNode {
  const go = useBible((s) => s.go)
  const error = useBible((s) => s.error)
  const index = useBible((s) => s.index)
  const languages = useBible((s) => s.languages)
  const hasTranslations = useBible((s) => s.translations.length > 0)
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  // Ctrl+F or Ctrl+L jumps to the box from anywhere in the Bible workspace.
  useEffect(() => {
    input.current?.focus()
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'l')) {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const suggestions = useMemo(() => {
    if (!focused || /\d\s*[:,. ]?\s*\d|\d\s*$/.test(text.replace(/^\s*[1-3]\.?\s*/, ''))) return []
    return text.trim() ? index.suggest(text, languages(), 6) : []
  }, [text, focused, index, languages])

  const complete = (name: string): void => {
    setText(`${name} `)
    setActive(0)
    input.current?.focus()
  }

  return (
    <div className="ref-bar">
      <div className="ref-box">
        <input
          ref={input}
          value={text}
          disabled={!hasTranslations}
          onChange={(e) => {
            setText(e.target.value)
            setActive(0)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 120)}
          onKeyDown={(e) => {
            if (suggestions.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              setActive((active + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length)
            } else if (suggestions.length && e.key === 'Tab') {
              e.preventDefault()
              complete(suggestions[active].name)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              void go(text).then((ok) => ok && input.current?.select())
            }
          }}
          placeholder="Reference or words: Jn 3:16, Zsolt 23, Ioan 3 16-18, szeretet"
          aria-label="Bible reference or search words"
          spellCheck={false}
        />
        {suggestions.length > 0 && (
          <ul className="ref-suggest" role="listbox">
            {suggestions.map((s, i) => (
              <li key={s.osis}>
                <button
                  className={i === active ? 'active' : ''}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    complete(s.name)
                  }}
                >
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className={`ref-hint ${error ? 'error' : ''}`}>
        {error || 'Enter opens the passage. Tab completes a book name. Words without numbers search the main translation.'}
      </p>
    </div>
  )
}

function Reader(): ReactNode {
  const reader = useBible((s) => s.reader)
  const selection = useBible((s) => s.selection)
  const clickVerse = useBible((s) => s.clickVerse)
  const selectAll = useBible((s) => s.selectAll)
  const stepChapter = useBible((s) => s.stepChapter)
  const shown = useBible(useShallow((s) => s.shown()))
  const bookName = useBible((s) => s.bookName)
  const goLive = useApp((s) => s.goLive)
  const body = useRef<HTMLDivElement>(null)
  const selected = useMemo(() => new Set(selection), [selection])

  // Bring the first selected verse into view when a passage opens.
  useLayoutEffect(() => {
    const el = body.current?.querySelector('.verse-row.selected')
    if (el) el.scrollIntoView({ block: 'center' })
    else body.current?.scrollTo({ top: 0 })
  }, [reader])

  if (!reader) return null
  const primary = shown[0]
  const title = `${bookName(primary, reader.book)} ${reader.chapters.length > 1 ? `${reader.chapters[0]}–${reader.chapters.at(-1)}` : reader.chapters[0]}`
  const picked = reader.rows.filter((r) => selected.has(r.key))
  const pickedLabel = picked.length ? formatRanges(referenceFromVerses(reader.book, picked).ranges, primary?.language ?? 'en') : ''

  return (
    <div className="reader">
      <div className="reader-head">
        <button className="secondary" onClick={() => void stepChapter(-1)} aria-label="Previous chapter">
          ‹
        </button>
        <h1>{title}</h1>
        <button className="secondary" onClick={() => void stepChapter(1)} aria-label="Next chapter">
          ›
        </button>
        <span className="reader-picked">{picked.length ? `Selected ${pickedLabel}` : 'Click a verse. Shift-click for a range, Ctrl-click to add.'}</span>
        <button className="secondary" onClick={selectAll}>
          Select chapter
        </button>
      </div>
      {shown.length > 1 && (
        <div className="verse-row head" style={{ ['--cols' as string]: shown.length }}>
          <span />
          {shown.map((t) => (
            <span key={t.id} className="verse-col-head">
              {t.abbrev} <span>{languageLabel(t.language)}</span>
            </span>
          ))}
        </div>
      )}
      <div className="reader-body" ref={body}>
        {reader.rows.map((row, i) => (
          <div key={row.key}>
            {reader.chapters.length > 1 && (i === 0 || reader.rows[i - 1].chapter !== row.chapter) && (
              <div className="reader-chapter">Chapter {row.chapter}</div>
            )}
            <button
              className={`verse-row ${selected.has(row.key) ? 'selected' : ''}`}
              style={{ ['--cols' as string]: shown.length }}
              onClick={(e) => clickVerse(row.key, e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : 'single')}
              onKeyDown={(e) => {
                // Enter sends the selection live, as everywhere else, instead of re-clicking the verse.
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.stopPropagation()
                  useApp.getState().sendPreviewLive()
                }
              }}
              onDoubleClick={() => {
                clickVerse(row.key, 'single')
                // The grid now holds this verse's slides.
                setTimeout(() => goLive(0), 0)
              }}
            >
              <span className="verse-num">{row.verse}</span>
              {row.texts.map((t, ti) => (
                <span key={ti} className={`verse-text ${t ? '' : 'missing'}`} lang={shown[ti]?.language}>
                  {t || 'Not in this translation'}
                </span>
              ))}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

function SearchResults(): ReactNode {
  const search = useBible((s) => s.search)
  const close = useBible((s) => s.closeSearch)
  const openChapter = useBible((s) => s.openChapter)
  const primary = useBible((s) => s.shown()[0])
  const bookName = useBible((s) => s.bookName)
  if (!search) return null
  const cv = primary?.language === 'hu' ? ',' : ':'
  return (
    <div className="reader">
      <div className="reader-head">
        <h1>
          {search.hits.length === 0
            ? 'No results'
            : `${search.hits.length}${search.hits.length >= 100 ? '+' : ''} ${search.hits.length === 1 ? 'verse' : 'verses'}`}{' '}
          for “{search.query}”
        </h1>
        <span className="reader-picked">{primary?.abbrev}</span>
        <button className="secondary" onClick={close}>
          Back to reading
        </button>
      </div>
      <ul className="reader-body search-hits">
        {search.hits.map((h) => (
          <li key={`${h.book}.${h.chapter}.${h.verse}`}>
            <button onClick={() => void openChapter(h.book, h.chapter, [h.chapter * 1000 + h.verse]).then(close)}>
              <span className="hit-ref">
                {bookName(primary, h.book)} {h.chapter}
                {cv}
                {h.verse}
              </span>
              <span className="hit-text">{h.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SlideStrip(): ReactNode {
  const item = useApp((s) => s.selected)
  const previewIndex = useApp((s) => s.previewIndex)
  const liveItem = useApp((s) => s.liveItem)
  const liveIndex = useApp((s) => s.liveIndex)
  const preview = useApp((s) => s.preview)
  const goLive = useApp((s) => s.goLive)
  const prefs = useBible((s) => s.prefs)
  const setPrefs = useBible((s) => s.setPrefs)
  const count = useBible((s) => s.shown().length)
  const isBible = !!item && item.id.startsWith('bible:')

  return (
    <div className="slide-strip">
      <div className="strip-head">
        <h2>{isBible && item ? item.title : 'Slides'}</h2>
        {isBible && item && (
          <button className="secondary small" onClick={() => addSelectionToService()} title="Keep this passage in the service, as it looks now">
            Add to service
          </button>
        )}
        {count > 1 && (
          <div className="segmented" role="group" aria-label="Layout">
            <button className={prefs.layout === 'columns' ? 'on' : ''} onClick={() => void setPrefs({ layout: 'columns' })}>
              Side by side
            </button>
            <button className={prefs.layout === 'stacked' ? 'on' : ''} onClick={() => void setPrefs({ layout: 'stacked' })}>
              Stacked
            </button>
          </div>
        )}
        <label className="strip-option">
          Verses per slide
          <select value={prefs.versesPerSlide} onChange={(e) => void setPrefs({ versesPerSlide: Number(e.target.value) })}>
            <option value={0}>Auto</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {isBible && item ? (
        <ol className="strip-list">
          {item.slides.map((slide, i) => {
            const live = liveItem?.id === item.id && liveIndex === i
            return (
              <li key={slide.id}>
                <button
                  className={`thumb ${live ? 'live' : ''} ${previewIndex === i ? 'preview' : ''}`}
                  onClick={() => preview(i)}
                  onDoubleClick={() => goLive(i)}
                  aria-label={`Slide ${i + 1}, ${slide.label}${live ? ', live' : ''}`}
                >
                  <Scaled className="thumb-canvas">
                    <AudienceSlide slide={slide} />
                  </Scaled>
                  <span className="thumb-label">
                    <span className="thumb-num">{i + 1}</span>
                    <span className="thumb-section">{slide.label}</span>
                    {live && <span className="thumb-live">Live</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="panel-note">Select verses to make slides. Enter sends the preview live; arrow keys step through.</p>
      )}
    </div>
  )
}

function Welcome(): ReactNode {
  const pickImport = useBible((s) => s.pickImport)
  const busy = useBible((s) => s.busy)
  return (
    <div className="bible-welcome">
      <h1>Add a Bible translation</h1>
      <p>
        Import the translations your church uses from a file. You can show up to {MAX_PARALLEL} side by side, for example
        Hungarian, Romanian and English.
      </p>
      <button className="primary" onClick={() => void pickImport()} disabled={busy}>
        {busy ? 'Reading…' : 'Import a translation…'}
      </button>
      <p className="muted">Or drop the file anywhere on this window.</p>
      <h2>Formats</h2>
      <ul>
        <li>
          <strong>Zefania XML</strong> (.xml), the most common format for free Bible downloads
        </li>
        <li>
          <strong>OSIS XML</strong>, as published by CrossWire and others
        </li>
        <li>
          <strong>USFM</strong> (.usfm, .sfm), one file per book or the whole .zip from eBible.org
        </li>
        <li>
          <strong>OpenSong</strong> Bible XML
        </li>
      </ul>
      <h2>Copyright</h2>
      <p>
        Many translations, including most modern Hungarian and Romanian ones, are under copyright. Import only texts your
        church may use: public domain editions, openly licensed ones, or ones you hold a licence for. The app does not
        download or share any text.
      </p>
    </div>
  )
}

export function BibleWorkspace(): ReactNode {
  const load = useBible((s) => s.load)
  const loaded = useBible((s) => s.loaded)
  const translations = useBible((s) => s.translations)
  const reader = useBible((s) => s.reader)
  const search = useBible((s) => s.search)
  const importing = useBible((s) => s.importing)
  const importError = useBible((s) => s.importError)
  const busy = useBible((s) => s.busy)
  const pickImport = useBible((s) => s.pickImport)
  const importPaths = useBible((s) => s.importPaths)
  const commitImport = useBible((s) => s.commitImport)
  const cancelImport = useBible((s) => s.cancelImport)
  const updateTranslation = useBible((s) => s.updateTranslation)
  const removeTranslation = useBible((s) => s.removeTranslation)
  const go = useBible((s) => s.go)
  const [editing, setEditing] = useState<Translation | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    void load().then(() => {
      const s = useBible.getState()
      if (!s.reader && s.shown().length) void go(s.shown()[0].language === 'hu' ? 'Jn 3,16' : 'Jn 3:16')
    })
  }, [load, go])

  if (!loaded) return <div className="panel-empty">Loading Bibles…</div>

  return (
    <div
      className={`bible ${dragging ? 'dragging' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const paths = [...e.dataTransfer.files].map((f) => window.bible.pathForFile(f)).filter(Boolean)
        void importPaths(paths)
      }}
    >
      <section className="panel bible-side" aria-label="Translations and books">
        <div className="panel-head with-action">
          <h2>Translations</h2>
          <button className="secondary small" onClick={() => void pickImport()} disabled={busy}>
            {busy ? 'Reading…' : 'Import…'}
          </button>
        </div>
        {translations.length > 0 ? (
          <>
            <TranslationList
              onEdit={(t) => {
                setConfirmRemove(false)
                setEditing(t)
              }}
            />
            <p className="panel-note">Tick up to {MAX_PARALLEL} to show them together. Number 1 is the main one.</p>
          </>
        ) : (
          <p className="panel-note">No translations yet.</p>
        )}
        {importError && <p className="panel-note error">{importError}</p>}
        <RangePicker />
        <BookNav />
      </section>

      <section className="bible-main" aria-label="Passage">
        {translations.length === 0 ? (
          <Welcome />
        ) : (
          <>
            <ReferenceBar />
            {search ? <SearchResults /> : reader ? <Reader /> : <p className="panel-note">Type a reference above, or pick a book on the left.</p>}
            <SlideStrip />
          </>
        )}
      </section>

      <MonitorPanel />

      {importing && (
        <TranslationDialog
          title="Import translation"
          saveLabel="Import"
          busy={busy}
          initial={{ name: importing.name, abbrev: importing.abbrev, language: importing.language, copyright: importing.copyright }}
          summary={
            <div className="import-summary">
              <p>
                {importing.format} · {importing.bookCount} books · {importing.verseCount.toLocaleString('en-GB')} verses ·{' '}
                {importing.files.length === 1 ? importing.files[0] : `${importing.files.length} files`}
              </p>
              <p className="import-sample">{importing.sample}</p>
              {importing.warnings.map((w) => (
                <p key={w} className="error">
                  {w}
                </p>
              ))}
              <p className="muted">Check that the sample reads correctly, and that your church may use this translation.</p>
            </div>
          }
          onSave={(meta) => void commitImport(meta)}
          onCancel={cancelImport}
        />
      )}

      {editing && (
        <TranslationDialog
          title="Translation"
          saveLabel="Save"
          initial={{ name: editing.name, abbrev: editing.abbrev, language: editing.language, copyright: editing.copyright }}
          summary={
            <p className="import-summary muted">
              {editing.format} · {editing.books.length} books · {editing.verseCount.toLocaleString('en-GB')} verses · from{' '}
              {editing.sourceFile || 'unknown file'}
            </p>
          }
          extra={
            confirmRemove ? (
              <span className="confirm-remove">
                Remove {editing.abbrev}?
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    void removeTranslation(editing.id)
                    setEditing(null)
                  }}
                >
                  Remove
                </button>
                <button type="button" className="secondary" onClick={() => setConfirmRemove(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" className="secondary danger-text" onClick={() => setConfirmRemove(true)}>
                Remove…
              </button>
            )
          }
          onSave={(meta) => {
            void updateTranslation(editing.id, meta)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  )
}
