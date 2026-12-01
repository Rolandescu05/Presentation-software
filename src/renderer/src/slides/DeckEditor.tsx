import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { buildDeckSlides, type Deck } from '@shared/deck'
import { AudienceSlide } from '../components/AudienceSlide'
import { openMenuAt } from '../components/ContextMenu'
import { toast } from '../components/Dialogs'
import { Icon } from '../components/Icon'
import { Scaled } from '../components/Scaled'
import { useApp } from '../store'
import { CanvasEditor } from './CanvasEditor'
import { FormatBar } from './FormatBar'
import { addToService, itemMenu, presentItem } from './SlidesLibrary'
import { useSlides } from './slidesStore'

const STRIP_MIME = 'application/x-vespers-deck-slide'

/** The slides of the deck down the left: click to edit, drag to reorder, right-click for more. */
function SlideStrip({ deck }: { deck: Deck }): ReactNode {
  const slideIndex = useSlides((s) => s.slideIndex)
  const store = useSlides.getState()
  const presentBackground = useApp((s) => s.live.background)
  const slides = useMemo(() => buildDeckSlides(deck), [deck])
  const [dropAt, setDropAt] = useState<number | null>(null)

  return (
    <ol className="deck-strip" aria-label="Slides">
      {slides.map((slide, i) => (
        <li
          key={slide.id}
          className={`deck-strip-row ${dropAt === i ? 'drop-before' : ''} ${dropAt === i + 1 && i === slides.length - 1 ? 'drop-after' : ''}`}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes(STRIP_MIME)) return
            e.preventDefault()
            const rect = e.currentTarget.getBoundingClientRect()
            setDropAt(e.clientY > rect.top + rect.height / 2 ? i + 1 : i)
          }}
          onDragLeave={() => setDropAt(null)}
          onDrop={(e) => {
            const from = Number(e.dataTransfer.getData(STRIP_MIME))
            const to = dropAt ?? i
            setDropAt(null)
            if (!Number.isFinite(from)) return
            e.preventDefault()
            store.moveSlide(from, to > from ? to - 1 : to)
          }}
        >
          <span className="deck-strip-num">{i + 1}</span>
          <button
            className={`thumb deck-thumb ${slideIndex === i ? 'preview' : ''}`}
            onClick={() => store.selectSlide(i)}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(STRIP_MIME, String(i))
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDragEnd={() => setDropAt(null)}
            onKeyDown={(e) => {
              if (e.key === 'Delete') store.removeSlide(i)
              else if (e.key === 'ArrowDown' && i < slides.length - 1) store.selectSlide(i + 1)
              else if (e.key === 'ArrowUp' && i > 0) store.selectSlide(i - 1)
              else return
              e.preventDefault()
              e.stopPropagation()
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              store.selectSlide(i)
              openMenuAt(e, [
                { label: 'New slide after', onSelect: () => store.addSlide(i) },
                { label: 'Duplicate slide', onSelect: () => store.duplicateSlide(i) },
                'divider',
                { label: 'Move up', disabled: i === 0, onSelect: () => store.moveSlide(i, i - 1) },
                { label: 'Move down', disabled: i === slides.length - 1, onSelect: () => store.moveSlide(i, i + 1) },
                'divider',
                { label: 'Delete slide', hint: 'Del', danger: true, onSelect: () => store.removeSlide(i) }
              ])
            }}
            aria-label={`Slide ${i + 1}`}
          >
            <Scaled className="thumb-canvas">
              <AudienceSlide slide={slide} fallbackBackground={presentBackground} />
            </Scaled>
          </button>
        </li>
      ))}
      <li>
        <button className="deck-strip-add" onClick={() => store.addSlide(deck.slides.length - 1)} title="Add a slide at the end">
          <Icon name="add" size={16} />
          New slide
        </button>
      </li>
    </ol>
  )
}

/** Edit a deck of slides: the strip of slides, the slide itself and the formatting bar. */
export function DeckEditor({ deck }: { deck: Deck }): ReactNode {
  const slideIndex = useSlides((s) => s.slideIndex)
  const status = useSlides((s) => s.status)
  const canUndo = useSlides((s) => s.past.length > 0)
  const canRedo = useSlides((s) => s.future.length > 0)
  const library = useSlides((s) => s.library)
  const store = useSlides.getState()
  const [name, setName] = useState(deck.name)
  const slide = deck.slides[Math.min(slideIndex, deck.slides.length - 1)]

  useEffect(() => setName(deck.name), [deck.id, deck.name])

  // Undo and redo for the slides, unless the service panel has the focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('.service-panel, .modal-backdrop') || target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) store.undo()
      else if (key === 'y' || (key === 'z' && e.shiftKey)) store.redo()
      else if (key === 'm') store.addSlide()
      else if (key === 's') void store.flush().then(() => toast('Slides saved'))
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    // Capture, so it runs before the app-wide shortcuts (which undo the service).
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [store])

  const libraryItem = library?.items.find((i) => i.id === deck.id)
  const addPictures = async (): Promise<void> => {
    const files = await window.slides.pickImages()
    await store.addImages(files)
  }

  return (
    <div className="deck-editor">
      <div className="editor-head">
        <input
          className="editor-title"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => (name.trim() ? store.rename(name) : setName(deck.name))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
          aria-label="Name"
        />
        <p className="editor-meta">
          {[
            `${deck.slides.length} ${deck.slides.length === 1 ? 'slide' : 'slides'}`,
            deck.source === 'pptx' ? 'From PowerPoint' : deck.source === 'pptx-pictures' ? 'From PowerPoint, as pictures' : '',
            status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : 'Saved'
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <div className="editor-head-actions">
          <button className="secondary" onClick={() => void presentItem({ id: deck.id, kind: 'deck' })} title="Open these slides in Present to put them on the screens">
            <Icon name="present" size={14} />
            Show in Present
          </button>
          <button className="secondary" onClick={() => addToService({ id: deck.id, kind: 'deck', name: deck.name })} title="Add to the end of the service">
            Add to service
          </button>
          {libraryItem && library && (
            <button
              className="icon-button"
              aria-label="More"
              title="Rename, duplicate, move, delete"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                openMenuAt({ clientX: rect.left, clientY: rect.bottom + 4, currentTarget: e.currentTarget }, itemMenu(libraryItem, library))
              }}
            >
              <Icon name="more" size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="deck-toolbar" role="toolbar" aria-label="Insert">
        <button className="secondary small" onClick={() => store.addSlide()} title="New slide after this one (Ctrl+M)">
          <Icon name="add" size={14} />
          Slide
        </button>
        <span className="toolbar-sep" />
        <button className="secondary small" onClick={() => store.addText()} title="Add a text box">
          <Icon name="text" size={14} />
          Text
        </button>
        <button className="secondary small" onClick={() => void addPictures()} title="Add pictures from the computer. You can also drop or paste them onto the slide.">
          <Icon name="image-add" size={14} />
          Picture
        </button>
        <button
          className="secondary small"
          onClick={() => store.addText({ text: '', fill: '#000000', fillOpacity: 0.55, x: 0, y: 780, w: 1920, h: 300, autoFit: true })}
          title="Add a coloured box, e.g. a dark band behind text"
        >
          <Icon name="box" size={14} />
          Box
        </button>
        <span className="toolbar-sep" />
        <button className="icon-button" onClick={() => store.undo()} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Icon name="undo" size={15} />
        </button>
        <button className="icon-button" onClick={() => store.redo()} disabled={!canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
          <Icon name="redo" size={15} />
        </button>
        <span className="deck-toolbar-hint">Double-click text to type. Drop or paste pictures onto the slide.</span>
      </div>

      {slide && <FormatBar slide={slide} />}

      <div className="deck-body">
        <SlideStrip deck={deck} />
        {slide && <CanvasEditor slide={slide} />}
      </div>
    </div>
  )
}
