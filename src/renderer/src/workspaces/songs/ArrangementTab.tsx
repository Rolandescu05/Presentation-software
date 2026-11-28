import { useState, type ReactNode } from 'react'
import { SECTION_STYLES, sectionLabel } from '@shared/sections'
import { buildSongSlides } from '@shared/slides'
import type { Arrangement, Song, SongSection } from '@shared/types'
import { newId, useEditor } from '../../editorStore'
import { Icon } from '../../components/Icon'

const short = (s: SongSection): string =>
  s.label ? s.label : `${SECTION_STYLES[s.type].short}${s.number ?? ''}`
const long = (s: SongSection): string => s.label || sectionLabel(s.type, s.number)

/** Chorus after every verse; a bridge (if any) before the last chorus. */
function chorusAfterVerses(song: Song): string[] {
  const chorus = song.sections.find((s) => s.type === 'chorus')
  const pre = song.sections.find((s) => s.type === 'prechorus')
  const bridge = song.sections.find((s) => s.type === 'bridge')
  const order: string[] = []
  for (const s of song.sections) {
    if (s.type === 'chorus' || s.type === 'prechorus' || s.type === 'bridge') continue
    order.push(s.id)
    if (s.type === 'verse' && chorus) order.push(...(pre ? [pre.id] : []), chorus.id)
  }
  if (bridge) order.push(bridge.id, ...(chorus ? [chorus.id] : []))
  return order
}

export function ArrangementTab(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const update = useEditor((s) => s.update)
  const [activeId, setActiveId] = useState<string>(draft.arrangements[0]?.id ?? '')
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const active = draft.arrangements.find((a) => a.id === activeId) ?? draft.arrangements[0]
  const byId = new Map(draft.sections.map((s) => [s.id, s]))

  const setArrangement = (change: (a: Arrangement) => Arrangement, key = ''): void =>
    update((song) => ({ ...song, arrangements: song.arrangements.map((a) => (a.id === active.id ? change(a) : a)) }), key)
  const setOrder = (order: string[]): void => setArrangement((a) => ({ ...a, order }))

  const addArrangement = (order: string[], name: string): void => {
    const id = newId()
    update((song) => ({ ...song, arrangements: [...song.arrangements, { id, name, order }] }))
    setActiveId(id)
  }

  if (!active) {
    return (
      <div className="tab-body">
        <button className="secondary" onClick={() => addArrangement([], 'Default')}>
          Add an arrangement
        </button>
      </div>
    )
  }

  const isDefault = draft.arrangements[0]?.id === active.id
  const slides = buildSongSlides(draft, { arrangementId: active.id }).length
  const missing = draft.sections.filter((s) => active.order.length > 0 && !active.order.includes(s.id))

  return (
    <div className="tab-body">
      <div className="arrangement-pills" role="tablist" aria-label="Arrangements">
        {draft.arrangements.map((a, i) => (
          <button key={a.id} role="tab" aria-selected={a.id === active.id} className={`pill ${a.id === active.id ? 'on' : ''}`} onClick={() => setActiveId(a.id)}>
            {a.name}
            {i === 0 && <span className="pill-note">default</span>}
          </button>
        ))}
        <button
          className="pill add"
          onClick={() => addArrangement(active.order.length ? [...active.order] : draft.sections.map((s) => s.id), `Arrangement ${draft.arrangements.length + 1}`)}
        >
          + New arrangement
        </button>
      </div>

      <div className="arrangement-head">
        <label className="field grow">
          <span>Name</span>
          <input value={active.name} onChange={(e) => setArrangement((a) => ({ ...a, name: e.target.value }), `arrname:${active.id}`)} />
        </label>
        <div className="arrangement-actions">
          <button
            className="secondary"
            disabled={isDefault}
            title="The default arrangement is used when the song is opened in Present"
            onClick={() => update((song) => ({ ...song, arrangements: [active, ...song.arrangements.filter((a) => a.id !== active.id)] }))}
          >
            {isDefault ? 'Default arrangement' : 'Make default'}
          </button>
          <button
            className="secondary"
            disabled={draft.arrangements.length < 2}
            onClick={() => {
              update((song) => ({ ...song, arrangements: song.arrangements.filter((a) => a.id !== active.id) }))
              setActiveId(draft.arrangements.find((a) => a.id !== active.id)?.id ?? '')
            }}
          >
            Delete
          </button>
        </div>
      </div>

      <h3 className="sub-heading">
        Order <span className="muted">· {slides} slides · drag to reorder</span>
      </h3>
      <ol className="order-strip" onDragOver={(e) => e.preventDefault()}>
        {active.order.length === 0 && <li className="order-empty">Empty: the slides follow the sections as they are written.</li>}
        {active.order.map((id, i) => {
          const section = byId.get(id)
          if (!section) return null
          return (
            <li
              key={`${id}:${i}`}
              className={`order-chip ${dropAt === i && dragFrom !== null ? 'drop' : ''}`}
              style={{ background: SECTION_STYLES[section.type].colour }}
              draggable
              onDragStart={(e) => {
                setDragFrom(i)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragEnter={() => setDropAt(i)}
              onDragEnd={() => {
                setDragFrom(null)
                setDropAt(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragFrom === null) return
                const order = [...active.order]
                const [item] = order.splice(dragFrom, 1)
                order.splice(i, 0, item)
                setOrder(order)
                setDragFrom(null)
                setDropAt(null)
              }}
              title={long(section)}
            >
              <button
                className="order-chip-label"
                aria-label={`${long(section)}, position ${i + 1}. Alt+Left or Alt+Right to move`}
                onKeyDown={(e) => {
                  if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
                  e.preventDefault()
                  const to = i + (e.key === 'ArrowLeft' ? -1 : 1)
                  if (to < 0 || to >= active.order.length) return
                  const order = [...active.order]
                  ;[order[i], order[to]] = [order[to], order[i]]
                  setOrder(order)
                }}
              >
                {short(section)}
              </button>
              <button className="order-chip-x" aria-label={`Remove ${long(section)} here`} onClick={() => setOrder(active.order.filter((_, j) => j !== i))}>
                <Icon name="close" size={11} />
              </button>
            </li>
          )
        })}
      </ol>

      <h3 className="sub-heading">Add a section</h3>
      <div className="section-palette">
        {draft.sections.map((s) => (
          <button
            key={s.id}
            className={`palette-chip ${missing.includes(s) ? 'missing' : ''}`}
            style={{ borderColor: SECTION_STYLES[s.type].colour }}
            title={missing.includes(s) ? 'Not used in this arrangement yet' : undefined}
            onClick={() => setOrder([...(active.order.length ? active.order : draft.sections.map((x) => x.id)), s.id])}
          >
            <span className="palette-dot" style={{ background: SECTION_STYLES[s.type].colour }} />
            {long(s)}
          </button>
        ))}
      </div>

      <h3 className="sub-heading">Quick start</h3>
      <div className="quick-orders">
        <button className="secondary" onClick={() => setOrder(draft.sections.map((s) => s.id))}>
          As written
        </button>
        <button className="secondary" disabled={!draft.sections.some((s) => s.type === 'chorus')} onClick={() => setOrder(chorusAfterVerses(draft))}>
          Chorus after every verse
        </button>
        <button className="secondary" onClick={() => setOrder([])}>
          Clear
        </button>
      </div>
      <p className="hint">
        In Present, pick another arrangement from the list above the slides, e.g. a short version for the end of the
        service. The default one opens first.
      </p>
    </div>
  )
}
