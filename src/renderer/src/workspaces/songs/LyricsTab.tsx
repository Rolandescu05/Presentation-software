import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SECTION_STYLES, sectionLabel } from '@shared/sections'
import { splitSection } from '@shared/slides'
import { sectionsToText, textToSections } from '@shared/songtext'
import type { SectionType, Song, SongSection } from '@shared/types'
import { toast } from '../../components/Dialogs'
import { newId, nextNumber, useEditor } from '../../editorStore'
import { Icon } from '../../components/Icon'

const TYPES = Object.keys(SECTION_STYLES) as SectionType[]
const QUICK: SectionType[] = ['verse', 'chorus', 'prechorus', 'bridge']

/** New sections also go at the end of the default arrangement, so they show up on the slides. */
export function addToDefaultArrangement(before: Song, after: Song): Song {
  const known = new Set(before.sections.map((s) => s.id))
  const added = after.sections.filter((s) => !known.has(s.id)).map((s) => s.id)
  const [first, ...rest] = after.arrangements
  if (!first || first.order.length === 0 || added.length === 0) return after
  return { ...after, arrangements: [{ ...first, order: [...first.order, ...added] }, ...rest] }
}

function readMode(): 'sections' | 'text' {
  try {
    return localStorage.getItem('editor.lyricsMode') === 'text' ? 'text' : 'sections'
  } catch {
    return 'sections'
  }
}

function AutoTextarea({ value, onChange, placeholder, autoFocus }: {
  value: string
  onChange(value: string): void
  placeholder?: string
  autoFocus?: boolean
}): ReactNode {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      className="lyrics-input"
      value={value}
      spellCheck={false}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      rows={3}
    />
  )
}

function SectionCard({ section, index, count, focus }: { section: SongSection; index: number; count: number; focus: boolean }): ReactNode {
  const update = useEditor((s) => s.update)
  const linesPerSlide = useEditor((s) => s.draft?.style.linesPerSlide ?? 4)
  const slides = splitSection(section.body, linesPerSlide).length
  const colour = SECTION_STYLES[section.type].colour

  const change = (patch: Partial<SongSection>, key = ''): void =>
    update((song) => ({ ...song, sections: song.sections.map((s) => (s.id === section.id ? { ...s, ...patch } : s)) }), key)
  const move = (delta: number): void =>
    update((song) => {
      const sections = [...song.sections]
      const [item] = sections.splice(index, 1)
      sections.splice(index + delta, 0, item)
      return { ...song, sections }
    })

  return (
    <div className="section-card" style={{ borderLeftColor: colour }}>
      <div className="section-head">
        <select
          value={section.type}
          aria-label="Section type"
          onChange={(e) => {
            const type = e.target.value as SectionType
            update((song) => ({
              ...song,
              sections: song.sections.map((s) => (s.id === section.id ? { ...s, type, number: type === s.type ? s.number : nextNumber(song, type) } : s))
            }))
          }}
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {SECTION_STYLES[t].name}
            </option>
          ))}
        </select>
        <input
          className="section-number"
          type="number"
          min={1}
          max={99}
          value={section.number ?? ''}
          placeholder="#"
          aria-label="Number"
          onChange={(e) => change({ number: e.target.value ? Number(e.target.value) : null }, `num:${section.id}`)}
        />
        <input
          className="section-label"
          value={section.label}
          placeholder={sectionLabel(section.type, section.number)}
          aria-label="Custom name"
          title="Optional custom name, shown instead of the automatic one"
          onChange={(e) => change({ label: e.target.value }, `label:${section.id}`)}
        />
        <span className="section-slides">
          {slides} {slides === 1 ? 'slide' : 'slides'}
        </span>
        <div className="section-tools">
          <button className="tool" title="Move up" aria-label="Move up" disabled={index === 0} onClick={() => move(-1)}>
            <Icon name="up" size={14} />
          </button>
          <button className="tool" title="Move down" aria-label="Move down" disabled={index === count - 1} onClick={() => move(1)}>
            <Icon name="down" size={14} />
          </button>
          <button
            className="tool"
            title="Duplicate"
            aria-label="Duplicate"
            onClick={() =>
              update((song) => {
                const copy = { ...section, id: newId(), number: section.number ? nextNumber(song, section.type) : null }
                const sections = [...song.sections]
                sections.splice(index + 1, 0, copy)
                return addToDefaultArrangement(song, { ...song, sections })
              })
            }
          >
            <Icon name="copy" size={13} />
          </button>
          <button
            className="tool danger"
            title="Delete section"
            aria-label="Delete section"
            onClick={() => {
              update((song) => ({ ...song, sections: song.sections.filter((s) => s.id !== section.id) }))
              toast(`Removed ${section.label || sectionLabel(section.type, section.number)}. Ctrl+Z brings it back.`)
            }}
          >
            <Icon name="trash" size={13} />
          </button>
        </div>
      </div>
      <AutoTextarea
        value={section.body}
        autoFocus={focus}
        placeholder="Type the lyrics. A blank line starts a new slide. Chords go in brackets: [G]Amazing [C]grace"
        onChange={(body) => change({ body }, `body:${section.id}`)}
      />
    </div>
  )
}

function TextMode(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const update = useEditor((s) => s.update)
  // Keep the user's own text while typing; only the sections are derived from it.
  const [text, setText] = useState(() => sectionsToText(draft.sections))
  const lastSections = useRef(draft.sections)
  useEffect(() => {
    // Undo or another tab changed the sections: show them.
    if (draft.sections !== lastSections.current) {
      setText(sectionsToText(draft.sections))
      lastSections.current = draft.sections
    }
  }, [draft.sections])

  return (
    <div className="text-mode">
      <AutoTextarea
        value={text}
        onChange={(value) => {
          setText(value)
          update((song) => {
            const next = { ...song, sections: textToSections(value, song.sections, newId) }
            lastSections.current = next.sections
            return addToDefaultArrangement(song, next)
          }, 'text')
          // The store keeps the arrangement in step; remember what we produced.
          lastSections.current = useEditor.getState().draft?.sections ?? lastSections.current
        }}
        placeholder={'[Verse 1]\nFirst line\nSecond line\n\n[Chorus]\n...'}
      />
      <p className="hint">
        Put each section name in brackets on its own line, like <code>[Verse 1]</code>, <code>[Chorus]</code>,{' '}
        <code>[Refren]</code> or <code>[Versszak 2]</code>. A blank line starts a new slide. Chords can go in brackets
        inside the words, or on their own line above the words: they are moved into place.
      </p>
    </div>
  )
}

export function LyricsTab(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const update = useEditor((s) => s.update)
  const [mode, setMode] = useState(readMode)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [more, setMore] = useState<SectionType>('intro')

  const switchMode = (m: 'sections' | 'text'): void => {
    setMode(m)
    try {
      localStorage.setItem('editor.lyricsMode', m)
    } catch {
      // Not remembered; fine.
    }
  }

  const add = (type: SectionType): void => {
    const id = newId()
    update((song) =>
      addToDefaultArrangement(song, {
        ...song,
        sections: [...song.sections, { id, type, number: nextNumber(song, type), label: '', body: '' }]
      })
    )
    setFocusId(id)
  }

  return (
    <div className="tab-body">
      <div className="tab-toolbar">
        <div className="segmented" role="tablist" aria-label="Lyrics view">
          <button className={mode === 'sections' ? 'on' : ''} onClick={() => switchMode('sections')}>
            Sections
          </button>
          <button className={mode === 'text' ? 'on' : ''} onClick={() => switchMode('text')}>
            Whole song as text
          </button>
        </div>
        <span className="toolbar-note">
          {draft.sections.length} sections · blank line = new slide · up to {draft.style.linesPerSlide ?? 4} lines per slide
        </span>
      </div>

      {mode === 'text' ? (
        <TextMode />
      ) : (
        <>
          {draft.sections.map((section, i) => (
            <SectionCard key={section.id} section={section} index={i} count={draft.sections.length} focus={focusId === section.id} />
          ))}
          <div className="add-section">
            <span>Add</span>
            {QUICK.map((t) => (
              <button key={t} className="chip-button" onClick={() => add(t)} style={{ borderColor: SECTION_STYLES[t].colour }}>
                + {SECTION_STYLES[t].name}
              </button>
            ))}
            <select value={more} onChange={(e) => setMore(e.target.value as SectionType)} aria-label="Other section type">
              {TYPES.filter((t) => !QUICK.includes(t)).map((t) => (
                <option key={t} value={t}>
                  {SECTION_STYLES[t].name}
                </option>
              ))}
            </select>
            <button className="chip-button" onClick={() => add(more)}>
              + Add
            </button>
          </div>
        </>
      )}
    </div>
  )
}
