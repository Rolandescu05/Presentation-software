import { useEffect, useRef, useState, type ReactNode } from 'react'
import { copyChordsByWords, hasChords, joinChords, placeChords } from '@shared/chordpro'
import { ALL_KEYS, chordsInKey, isChord, usesGermanNames } from '@shared/chords'
import { SECTION_STYLES, sectionLabel } from '@shared/sections'
import type { SongSection } from '@shared/types'
import { toast } from '../../components/Dialogs'
import { useEditor } from '../../editorStore'
import { transposeSong } from '../../songActions'

/** null: no brush (click opens a chord box). "": eraser. Otherwise the chord to stamp. */
type Brush = string | null

interface Popover {
  sectionId: string
  line: number
  at: number
  x: number
  y: number
  value: string
}

function setChordAt(body: string, lineIndex: number, at: number, chord: string | null): string {
  const lines = body.split('\n')
  const placed = placeChords(lines[lineIndex] ?? '')
  if (chord) placed.chords.set(at, chord)
  else placed.chords.delete(at)
  lines[lineIndex] = joinChords(placed)
  return lines.join('\n')
}

function ChordLineEditor({
  line,
  onPick
}: {
  line: string
  onPick(at: number, current: string | undefined, target: HTMLElement): void
}): ReactNode {
  const { text, chords } = placeChords(line)
  const chars = text.split('')
  const beyondEntries = [...chords.entries()].filter(([at]) => at >= chars.length)
  const beyond = beyondEntries.map(([, c]) => c)
  if (text.trim() === '' && chords.size === 0) return <div className="cp-line blank" />
  return (
    <div className="cp-line">
      {chars.map((ch, i) => {
        const chord = chords.get(i)
        return (
          <span
            key={i}
            className={`cp-char ${ch === ' ' ? 'space' : ''} ${chord ? 'has' : ''}`}
            onClick={(e) => onPick(i, chord, e.currentTarget)}
          >
            {chord && <span className="cp-chord">{chord}</span>}
            {ch === ' ' ? ' ' : ch}
          </span>
        )
      })}
      <span
        className={`cp-char cp-end ${beyond.length ? 'has' : ''}`}
        title="Chord after the last word"
        onClick={(e) => onPick(beyondEntries[0]?.[0] ?? chars.length, beyond[0], e.currentTarget)}
      >
        {beyond.length > 0 && <span className="cp-chord">{beyond.join(' ')}</span>}
        {'  '}
      </span>
    </div>
  )
}

function ChordBox({ popover, keyChords, onDone }: { popover: Popover; keyChords: string[]; onDone(value: string | null | undefined): void }): ReactNode {
  const [value, setValue] = useState(popover.value)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.select(), [])
  const valid = value.trim() === '' || value.trim().split(/\s+/).every(isChord)
  return (
    <div className="chord-box" style={{ left: popover.x, top: popover.y }} onMouseDown={(e) => e.stopPropagation()}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onDone(value.trim() || null)
        }}
      >
        <input
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="e.g. G, Em7, D/F#"
          aria-label="Chord"
          className={valid ? '' : 'invalid'}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              onDone(undefined)
            }
          }}
        />
        <button type="submit" className="primary">
          Set
        </button>
      </form>
      <div className="chord-box-chips">
        {keyChords.map((c) => (
          <button key={c} className="chord-chip" onClick={() => onDone(c)}>
            {c}
          </button>
        ))}
        {popover.value && (
          <button className="chord-chip remove" onClick={() => onDone(null)}>
            Remove
          </button>
        )}
      </div>
      {!valid && <p className="chord-box-warn">That does not look like a chord, but it will be kept as typed.</p>}
    </div>
  )
}

export function ChordsTab(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const update = useEditor((s) => s.update)
  const [brush, setBrush] = useState<Brush>(null)
  const [custom, setCustom] = useState('')
  const [popover, setPopover] = useState<Popover | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const all = draft.sections.map((s) => s.body).join('\n')
  const german = usesGermanNames(all)
  const keyChords = chordsInKey(draft.defaultKey || 'C', german)
  const withChords = draft.sections.filter((s) => hasChords(s.body))

  useEffect(() => {
    if (!popover) return
    const close = (e: MouseEvent): void => {
      if (!(e.target as HTMLElement).closest('.chord-box, .cp-char')) setPopover(null)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [popover])

  const setBody = (sectionId: string, body: string, key = ''): void =>
    update((song) => ({ ...song, sections: song.sections.map((s) => (s.id === sectionId ? { ...s, body } : s)) }), key)

  const pick = (section: SongSection, line: number) => (at: number, current: string | undefined, target: HTMLElement) => {
    if (brush !== null) {
      const next = brush === '' || current === brush ? null : brush
      setBody(section.id, setChordAt(section.body, line, at, next), `brush:${section.id}`)
      return
    }
    const box = area.current!.getBoundingClientRect()
    const rect = target.getBoundingClientRect()
    setPopover({
      sectionId: section.id,
      line,
      at,
      x: Math.min(rect.left - box.left, box.width - 300),
      y: rect.bottom - box.top + area.current!.scrollTop + 6,
      value: current ?? ''
    })
  }

  return (
    <div className="tab-body chords-tab" ref={area}>
      <div className="tab-toolbar wrap">
        <label className="inline-field">
          <span>Key</span>
          <select
            value={draft.defaultKey}
            onChange={(e) => update((s) => ({ ...s, defaultKey: e.target.value }))}
            aria-label="Song key"
          >
            <option value="">Not set</option>
            {(ALL_KEYS.includes(draft.defaultKey) || !draft.defaultKey ? ALL_KEYS : [draft.defaultKey, ...ALL_KEYS]).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <div className="button-group" role="group" aria-label="Transpose">
          <span>Transpose</span>
          <button className="secondary" title="Down a half step" onClick={() => update((s) => transposeSong(s, -1))}>
            −½
          </button>
          <button className="secondary" title="Up a half step" onClick={() => update((s) => transposeSong(s, 1))}>
            +½
          </button>
        </div>
        <button
          className="secondary"
          disabled={withChords.length === 0}
          onClick={() => {
            update((s) => ({ ...s, sections: s.sections.map((x) => ({ ...x, body: x.body.replace(/\[[^\]\n]*\]/g, '') })) }))
            toast('All chords removed. Ctrl+Z brings them back.')
          }}
        >
          Remove all chords
        </button>
      </div>

      <div className="brush-bar">
        <span className="brush-label">Click to place</span>
        <button className={`chord-chip ${brush === null ? 'on' : ''}`} onClick={() => setBrush(null)} title="Click a letter to type a chord">
          Type…
        </button>
        {keyChords.map((c) => (
          <button key={c} className={`chord-chip ${brush === c ? 'on' : ''}`} onClick={() => setBrush(brush === c ? null : c)}>
            {c}
          </button>
        ))}
        <form
          className="brush-custom"
          onSubmit={(e) => {
            e.preventDefault()
            if (custom.trim()) setBrush(custom.trim())
          }}
        >
          <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Other chord" aria-label="Other chord" />
        </form>
        <button className={`chord-chip eraser ${brush === '' ? 'on' : ''}`} onClick={() => setBrush(brush === '' ? null : '')}>
          Eraser
        </button>
      </div>
      <p className="hint">
        {brush === null
          ? 'Click a letter to put a chord above it. Click a chord to change or remove it.'
          : brush === ''
            ? 'Click a chord to remove it.'
            : `Click letters to place ${brush}. Click it again to remove it.`}{' '}
        Chords show only on the Stage screen, never on the audience TVs.
      </p>

      {draft.sections.map((section) => {
        const sources = withChords.filter((s) => s.id !== section.id)
        const lines = section.body.split('\n')
        return (
          <div key={section.id} className="chord-section" style={{ borderLeftColor: SECTION_STYLES[section.type].colour }}>
            <div className="chord-section-head">
              <h3>{section.label || sectionLabel(section.type, section.number)}</h3>
              {sources.length > 0 && (
                <select
                  value=""
                  aria-label="Copy chords from another section"
                  onChange={(e) => {
                    const from = draft.sections.find((s) => s.id === e.target.value)
                    if (!from) return
                    setBody(section.id, copyChordsByWords(from.body, section.body))
                    toast(`Copied chords from ${from.label || sectionLabel(from.type, from.number)}. Check them, then adjust.`)
                  }}
                >
                  <option value="">Copy chords from…</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label || sectionLabel(s.type, s.number)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {section.body.trim() === '' ? (
              <p className="hint">No lyrics yet. Add them on the Lyrics tab.</p>
            ) : (
              lines.map((line, i) => <ChordLineEditor key={i} line={line} onPick={pick(section, i)} />)
            )}
          </div>
        )
      })}

      {popover && (
        <ChordBox
          key={`${popover.sectionId}:${popover.line}:${popover.at}`}
          popover={popover}
          keyChords={keyChords}
          onDone={(value) => {
            const target = popover
            setPopover(null)
            if (value === undefined) return
            const section = useEditor.getState().draft?.sections.find((s) => s.id === target.sectionId)
            if (section) setBody(section.id, setChordAt(section.body, target.line, target.at, value))
          }}
        />
      )}
    </div>
  )
}
