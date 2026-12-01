import { useMemo, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { formatServiceDate, type ServiceItem, type TextItem } from '@shared/service'
import { buildTextSlides } from '@shared/slides'
import type { LibrarySong } from '@shared/types'
import { formatTrackTime, type SlideLibraryItem } from '@shared/deck'
import { agoText } from '@shared/usage'
import { openMenuAt, type MenuItem } from '../components/ContextMenu'
import { promptDialog, toast } from '../components/Dialogs'
import { Icon } from '../components/Icon'
import { audioServiceItem, deckServiceItem, headingItem, songItem, textItem, useService } from '../serviceStore'
import { SLIDE_ITEM_MIME } from '../slides/SlidesLibrary'
import { useSlides } from '../slides/slidesStore'
import { useApp } from '../store'
import { SONG_MIME } from './LibraryPanel'

/** Dragging an item inside the service carries its index. */
export const SERVICE_ITEM_MIME = 'application/x-vespers-service-item'

const COLLAPSED_KEY = 'vespers.serviceCollapsed'

function savedCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

const KIND_ICON: Record<ServiceItem['kind'], string> = { song: 'song', scripture: 'bible', text: 'text', deck: 'slides', audio: 'audio', heading: 'heading' }

function canDrop(e: DragEvent): boolean {
  const types = e.dataTransfer.types
  return types.includes(SONG_MIME) || types.includes(SERVICE_ITEM_MIME) || types.includes(SLIDE_ITEM_MIME)
}

/** Custom slides: a title and text where a blank line starts a new slide. */
function TextItemDialog({
  initial,
  onSave,
  onCancel
}: {
  initial: { title: string; text: string } | null
  onSave(title: string, text: string): void
  onCancel(): void
}): ReactNode {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [text, setText] = useState(initial?.text ?? '')
  const count = useMemo(() => buildTextSlides(text).length, [text])
  return (
    <div
      className="modal-backdrop"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <form
        className="dialog service-text-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Custom slides"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) onSave(title, text)
        }}
      >
        <h2>{initial ? 'Edit slides' : 'Custom slides'}</h2>
        <label className="field">
          <span>Title in the service</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Announcements" autoFocus />
        </label>
        <label className="field">
          <span>Text. A blank line starts a new slide.</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder={'Welcome to our service\n\nPrayer meeting on Wednesday at 18:00'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                if (text.trim()) onSave(title, text)
              }
            }}
          />
        </label>
        <div className="dialog-actions">
          <span className="dialog-count">{count === 0 ? 'No slides yet' : `${count} ${count === 1 ? 'slide' : 'slides'}`}</span>
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!text.trim()}>
            {initial ? 'Save' : 'Add to service'} <kbd>Ctrl+Enter</kbd>
          </button>
        </div>
      </form>
    </div>
  )
}

function itemDetail(item: ServiceItem, lib: LibrarySong | undefined, missing: boolean, slideItem?: SlideLibraryItem): string {
  switch (item.kind) {
    case 'song': {
      if (missing) return 'Not in the library'
      const used = lib?.lastUsed ? `used ${agoText(lib.lastUsed)}` : 'not used yet'
      return [lib?.language ? lib.language.toUpperCase() : 'Song', used].join(' · ')
    }
    case 'scripture': {
      const n = item.slides.length
      return `Scripture · ${n} ${n === 1 ? 'slide' : 'slides'}`
    }
    case 'text': {
      const n = buildTextSlides(item.text).length
      return `${n} ${n === 1 ? 'slide' : 'slides'}`
    }
    case 'deck': {
      if (missing) return 'Not in the Slides library'
      const n = slideItem?.slideCount ?? 0
      return `Slides · ${n} ${n === 1 ? 'slide' : 'slides'}`
    }
    case 'audio':
      if (missing) return 'Not in the Slides library'
      return slideItem?.duration ? `Audio · ${formatTrackTime(slideItem.duration)}` : 'Audio'
    case 'heading':
      return ''
  }
}

/**
 * The order of service. Drag songs in from the library, or right-click a song
 * and choose Add to service; drag items to reorder; double-click to go live.
 * Every change is saved straight away.
 */
export function ServicePanel(): ReactNode {
  const service = useService((s) => s.service)
  const status = useService((s) => s.status)
  const list = useService((s) => s.list)
  const past = useService((s) => s.past)
  const future = useService((s) => s.future)
  const canUndo = past.length > 0
  const canRedo = future.length > 0
  const store = useService.getState()
  const library = useApp((s) => s.library)
  const activeId = useApp((s) => s.selected?.serviceItemId)
  const liveId = useApp((s) => s.liveItem?.serviceItemId)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const [editing, setEditing] = useState<{ item: TextItem | null; index: number | null } | null>(null)
  const songs = useMemo(() => new Map((library?.songs ?? []).map((s) => [s.id, s])), [library])
  const slideLibrary = useSlides((s) => s.library)
  const slideItems = useMemo(() => new Map((slideLibrary?.items ?? []).map((s) => [s.id, s])), [slideLibrary])
  const mode = useApp((s) => s.mode)
  const [collapsed, setCollapsedState] = useState(savedCollapsed)
  const setCollapsed = (value: boolean): void => {
    setCollapsedState(value)
    try {
      localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0')
    } catch {
      // Only a convenience.
    }
  }

  if (collapsed) {
    return (
      <section className="service-panel collapsed" aria-label="Service">
        <button
          className="service-expand"
          onClick={() => setCollapsed(false)}
          title="Show the service"
          aria-label="Show the service"
        >
          <span className="service-expand-arrow">
            <Icon name="panel-open" size={16} />
          </span>
          <span className="service-expand-label">
            Service{service ? ` · ${service.items.filter((i) => i.kind !== 'heading').length}` : ''}
          </span>
        </button>
      </section>
    )
  }

  if (!service)
    return (
      <section className="panel service-panel">
        <div className="panel-empty">Loading service…</div>
      </section>
    )
  const items = service.items
  const itemCount = items.filter((i) => i.kind !== 'heading').length

  const promptHeading = async (index: number | null, item?: ServiceItem): Promise<void> => {
    const title = await promptDialog({
      title: item ? 'Rename' : 'Add a heading',
      label: item ? 'Title' : 'Heading, e.g. Sermon, Communion, Announcements',
      value: item?.title ?? '',
      confirmLabel: item ? 'Rename' : 'Add heading'
    })
    if (!title) return
    if (item) store.update(item.id, { title })
    else store.add([headingItem(title)], index)
  }

  const addMenu = (index: number | null): MenuItem[] => [
    { label: 'Quick text slides…', onSelect: () => setEditing({ item: null, index }) },
    { label: 'Slides or audio…', hint: 'Slides', onSelect: () => useApp.getState().setMode('slides') },
    { label: 'Heading…', onSelect: () => void promptHeading(index) },
    {
      label: 'Bible passage…',
      hint: 'Bible',
      onSelect: () => useApp.getState().setMode('bible')
    }
  ]

  const serviceMenu = (): MenuItem[] => [
    { heading: service.name },
    { label: 'Rename…', onSelect: () => void renameService() },
    'divider',
    { label: 'New service', onSelect: () => void store.create() },
    {
      label: 'Open service',
      disabled: list.length < 2,
      submenu: list.slice(0, 20).map((s) => ({
        label: [s.name, formatServiceDate(s.date)].filter(Boolean).join(' · '),
        hint: `${s.itemCount}`,
        checked: s.id === service.id,
        onSelect: () => void store.open(s.id)
      }))
    },
    'divider',
    { label: 'Save to file…', onSelect: () => void store.exportFile() },
    { label: 'Open from file…', onSelect: () => void store.importFile() },
    'divider',
    { label: 'Delete this service…', danger: true, onSelect: () => void store.removeService() }
  ]

  const openSlides = (id: string): void => {
    useApp.getState().setMode('slides')
    void useSlides.getState().open(id)
  }

  const removeItem = (item: ServiceItem): void => {
    store.remove(item.id)
    toast(`Removed “${item.title}”. Ctrl+Z brings it back.`)
  }

  const renameService = async (): Promise<void> => {
    const name = await promptDialog({ title: 'Rename service', label: 'Name', value: service.name, confirmLabel: 'Rename' })
    if (name) store.setInfo({ name })
  }

  const itemMenu = async (e: MouseEvent, item: ServiceItem, index: number): Promise<void> => {
    e.preventDefault()
    const at = { clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget }
    const song = item.kind === 'song' ? await window.api.getSong(item.songId) : null
    const app = useApp.getState()
    const menu: MenuItem[] = [{ heading: song?.title ?? item.title }]
    if (item.kind !== 'heading') {
      menu.push(
        { label: 'Go live', hint: 'Double-click', onSelect: () => void store.goLive(item.id) },
        { label: 'Show slides', onSelect: () => void store.show(item.id) },
        'divider'
      )
    }
    if (item.kind === 'song' && song) {
      if (song.arrangements.length > 1) {
        menu.push({
          label: 'Arrangement',
          submenu: song.arrangements.map((a, i) => ({
            label: a.name,
            checked: (item.arrangementId ?? song.arrangements[0].id) === a.id,
            onSelect: () => {
              store.update(item.id, { arrangementId: i === 0 ? null : a.id })
              if (app.selected?.serviceItemId === item.id) app.setArrangement(a.id)
            }
          }))
        })
      }
      menu.push({ label: 'Edit song…', onSelect: () => app.openEditor(song.id, 'lyrics') })
    }
    if (item.kind === 'text') menu.push({ label: 'Edit slides…', onSelect: () => setEditing({ item, index }) })
    if (item.kind === 'deck') menu.push({ label: 'Edit slides…', onSelect: () => openSlides(item.deckId) })
    if (item.kind === 'audio') menu.push({ label: 'Play', onSelect: () => void store.goLive(item.id) })
    if (item.kind !== 'song') menu.push({ label: 'Rename…', onSelect: () => void promptHeading(null, item) })
    menu.push(
      {
        label: item.note ? 'Edit note…' : 'Add note…',
        onSelect: async () => {
          const note = await promptDialog({
            title: 'Note for the operator',
            label: 'Shown under the item, e.g. “Pastor prays after verse 2”',
            value: item.note,
            confirmLabel: 'Save note'
          })
          if (note !== null) store.update(item.id, { note })
        }
      },
      ...(item.note ? [{ label: 'Remove note', onSelect: () => store.update(item.id, { note: '' }) }] : []),
      'divider',
      { label: 'Insert above', submenu: addMenu(index) },
      { label: 'Move up', hint: 'Alt+↑', disabled: index === 0, onSelect: () => store.move(index, index - 1) },
      { label: 'Move down', hint: 'Alt+↓', disabled: index === items.length - 1, onSelect: () => store.move(index, index + 2) },
      { label: 'Duplicate', onSelect: () => store.add([{ ...item, id: crypto.randomUUID() }], index + 1) },
      'divider',
      { label: 'Remove from service', hint: 'Del', danger: true, onSelect: () => removeItem(item) }
    )
    openMenuAt(at, menu)
  }

  const onRowKey = (e: KeyboardEvent, item: ServiceItem, index: number): void => {
    if (e.key === 'Delete' || e.key === 'Backspace') removeItem(item)
    else if (e.altKey && e.key === 'ArrowUp' && index > 0) store.move(index, index - 1)
    else if (e.altKey && e.key === 'ArrowDown' && index < items.length - 1) store.move(index, index + 2)
    else if (e.key === 'Enter' && item.kind !== 'heading') void store.goLive(item.id)
    else if (e.key === 'F2') {
      if (item.kind === 'text') setEditing({ item, index })
      else if (item.kind !== 'song') void promptHeading(null, item)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  /** Where a drop over a row lands: before it, or after it when over its lower half. */
  const rowDropIndex = (e: DragEvent, index: number): number => {
    const rect = e.currentTarget.getBoundingClientRect()
    return e.clientY > rect.top + rect.height / 2 ? index + 1 : index
  }

  const drop = (e: DragEvent, index: number): void => {
    e.preventDefault()
    e.stopPropagation()
    setDropIndex(null)
    setDragging(null)
    const from = e.dataTransfer.getData(SERVICE_ITEM_MIME)
    if (from !== '') {
      store.move(Number(from), index)
      return
    }
    const slideId = e.dataTransfer.getData(SLIDE_ITEM_MIME)
    const slide = slideId ? slideItems.get(slideId) : undefined
    if (slide) {
      store.add([slide.kind === 'audio' ? audioServiceItem(slide) : deckServiceItem(slide)], index)
      return
    }
    const id = e.dataTransfer.getData(SONG_MIME)
    const song = id ? songs.get(id) : undefined
    if (song) store.add([songItem(song)], index)
  }

  let number = 0
  return (
    <section
      className="panel service-panel"
      aria-label="Service"
      onDragOver={(e) => {
        if (!canDrop(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = e.dataTransfer.types.includes(SERVICE_ITEM_MIME) ? 'move' : 'copy'
        // Over the empty space below the items: drop at the end.
        if (!(e.target as HTMLElement).closest('.service-row')) setDropIndex(items.length)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropIndex(null)
      }}
      onDrop={(e) => canDrop(e) && drop(e, dropIndex ?? items.length)}
    >
      <div className="panel-head service-head">
        <h2>Service</h2>
        <div className="service-actions">
          <button
            className="icon-button"
            title={canUndo ? `Undo: ${past[past.length - 1].label} (Ctrl+Z)` : 'Nothing to undo'}
            aria-label="Undo"
            disabled={!canUndo}
            onClick={() => store.undo()}
          >
            <Icon name="undo" size={15} />
          </button>
          <button
            className="icon-button"
            title={canRedo ? `Redo: ${future[future.length - 1].label} (Ctrl+Y)` : 'Nothing to redo'}
            aria-label="Redo"
            disabled={!canRedo}
            onClick={() => store.redo()}
          >
            <Icon name="redo" size={15} />
          </button>
          <button
            className="icon-button"
            title="Add text slides, slides or a heading"
            aria-label="Add to service"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              openMenuAt({ clientX: rect.left, clientY: rect.bottom + 4, currentTarget: e.currentTarget }, addMenu(null))
            }}
          >
            <Icon name="add" size={16} />
          </button>
          <button
            className="icon-button"
            title="New, open, save to file"
            aria-label="Service menu"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              openMenuAt({ clientX: rect.left, clientY: rect.bottom + 4, currentTarget: e.currentTarget }, serviceMenu())
            }}
          >
            <Icon name="more" size={16} />
          </button>
          <button
            className="icon-button"
            title="Hide the service panel"
            aria-label="Hide the service panel"
            onClick={() => setCollapsed(true)}
          >
            <Icon name="panel-close" size={15} />
          </button>
        </div>
      </div>
      <div className="service-title">
        <button className="service-name" onClick={() => void renameService()} title="Rename">
          {service.name}
        </button>
        <div className="service-meta">
          <input
            type="date"
            className="service-date"
            value={service.date}
            onChange={(e) => store.setInfo({ date: e.target.value })}
            aria-label="Service date"
          />
          <span>
            {itemCount} {itemCount === 1 ? 'item' : 'items'}
          </span>
          <span
            className={`service-status ${status}`}
            title={status === 'error' ? 'Could not save. Changes are kept in this window.' : undefined}
          >
            {status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : 'Saved'}
          </span>
        </div>
      </div>

      <ol className={`service-list ${items.length === 0 ? 'empty' : ''}`}>
        {items.map((item, i) => {
          const lib = item.kind === 'song' ? songs.get(item.songId) : undefined
          const slideItem = item.kind === 'deck' ? slideItems.get(item.deckId) : item.kind === 'audio' ? slideItems.get(item.trackId) : undefined
          const missing =
            (item.kind === 'song' && !!library && !lib) || ((item.kind === 'deck' || item.kind === 'audio') && !!slideLibrary && !slideItem)
          const title = lib?.title ?? slideItem?.name ?? item.title
          const isLive = liveId === item.id
          if (item.kind !== 'heading') number++
          return (
            <li
              key={item.id}
              className={`service-row ${dropIndex === i ? 'drop-before' : ''} ${dropIndex === i + 1 && i === items.length - 1 ? 'drop-after' : ''}`}
              onDragOver={(e) => {
                if (!canDrop(e)) return
                e.preventDefault()
                e.stopPropagation()
                e.dataTransfer.dropEffect = e.dataTransfer.types.includes(SERVICE_ITEM_MIME) ? 'move' : 'copy'
                setDropIndex(rowDropIndex(e, i))
              }}
              onDrop={(e) => canDrop(e) && drop(e, rowDropIndex(e, i))}
            >
              <button
                className={`service-item ${item.kind} ${activeId === item.id ? 'selected' : ''} ${isLive ? 'live' : ''} ${missing ? 'missing' : ''} ${dragging === i ? 'dragging' : ''}`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(SERVICE_ITEM_MIME, String(i))
                  e.dataTransfer.effectAllowed = 'move'
                  setDragging(i)
                }}
                onDragEnd={() => {
                  setDragging(null)
                  setDropIndex(null)
                }}
                onClick={() => {
                  if (item.kind === 'heading') return
                  // In Songs a click opens the song in the editor, so it can be checked before the service.
                  if (mode === 'songs' && item.kind === 'song') useApp.getState().openEditor(item.songId, 'lyrics')
                  else if (mode === 'slides' && (item.kind === 'deck' || item.kind === 'audio')) openSlides(item.kind === 'deck' ? item.deckId : item.trackId)
                  else void store.show(item.id)
                }}
                onDoubleClick={() => (item.kind === 'heading' ? void promptHeading(null, item) : void store.goLive(item.id))}
                onContextMenu={(e) => void itemMenu(e, item, i)}
                onKeyDown={(e) => onRowKey(e, item, i)}
                aria-label={`${item.kind === 'heading' ? 'Heading' : `${number}.`} ${title}${isLive ? ', live' : ''}`}
              >
                {item.kind === 'heading' ? (
                  <span className="service-heading-text">{title}</span>
                ) : (
                  <>
                    <span className="service-num">{number}</span>
                    <span className="service-icon">
                      <Icon name={KIND_ICON[item.kind]} size={13} />
                    </span>
                    <span className="service-text">
                      <span className="service-item-title">{title}</span>
                      <span className="service-item-sub">
                        {itemDetail(item, lib, missing, slideItem)}
                        {item.note && <span className="service-note"> · {item.note}</span>}
                      </span>
                    </span>
                    {isLive && <span className="service-live">Live</span>}
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ol>

      {items.length === 0 && (
        <div className={`service-empty ${dropIndex !== null ? 'drop' : ''}`}>
          <p>In Songs, drag a song here, or right-click it and choose Add to service.</p>
          <p>In Bible, pick the verses and press Add to service.</p>
          <p>In Slides, drag slides or audio here.</p>
          <p>The + button above adds text slides and headings.</p>
        </div>
      )}
      {items.length > 0 && dropIndex === null && (
        <p className="service-hint">Double-click to go live. At the end of an item, → carries on with the next.</p>
      )}

      {editing && (
        <TextItemDialog
          initial={editing.item}
          onCancel={() => setEditing(null)}
          onSave={(title, text) => {
            if (editing.item) store.update(editing.item.id, { title: title.trim() || editing.item.title, text })
            else store.add([textItem(title || text.split('\n')[0].slice(0, 60), text)], editing.index)
            setEditing(null)
          }}
        />
      )}
    </section>
  )
}
