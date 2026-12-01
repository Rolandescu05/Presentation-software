import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { CANVAS_H, CANVAS_W, fontCss, type DeckSlide, type SlideElement, type TextElement } from '@shared/deck'
import { BackgroundView } from '../components/Background'
import { ImageBox, TextBox } from '../components/CanvasSlide'
import { toast } from '../components/Dialogs'
import { defaultTheme } from '../components/slide-theme'
import { useApp } from '../store'
import { useSlides } from './slidesStore'

type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const SNAP = 14
const ELEMENTS_MIME = 'application/x-vespers-elements'

interface Drag {
  kind: 'move' | 'resize'
  handle?: Handle
  startX: number
  startY: number
  /** Elements as they were when the drag began. */
  start: SlideElement[]
  key: string
  moved: boolean
}

/** Snap a box being moved to the canvas edges and centre lines. Returns the shift and the guides to draw. */
function snapMove(x: number, y: number, w: number, h: number): { dx: number; dy: number; guides: { x?: number; y?: number }[] } {
  const guides: { x?: number; y?: number }[] = []
  let dx = 0
  let dy = 0
  const xs: [number, number][] = [
    [x, 0],
    [x + w / 2, CANVAS_W / 2],
    [x + w, CANVAS_W]
  ]
  for (const [edge, target] of xs) {
    if (Math.abs(edge - target) < SNAP) {
      dx = target - edge
      guides.push({ x: target })
      break
    }
  }
  const ys: [number, number][] = [
    [y, 0],
    [y + h / 2, CANVAS_H / 2],
    [y + h, CANVAS_H]
  ]
  for (const [edge, target] of ys) {
    if (Math.abs(edge - target) < SNAP) {
      dy = target - edge
      guides.push({ y: target })
      break
    }
  }
  return { dx, dy, guides }
}

function resized(el: SlideElement, handle: Handle, dx: number, dy: number, keepShape: boolean): Partial<SlideElement> {
  let { x, y, w, h } = el
  if (handle.includes('e')) w = Math.max(20, el.w + dx)
  if (handle.includes('s')) h = Math.max(20, el.h + dy)
  if (handle.includes('w')) {
    w = Math.max(20, el.w - dx)
    x = el.x + el.w - w
  }
  if (handle.includes('n')) {
    h = Math.max(20, el.h - dy)
    y = el.y + el.h - h
  }
  if (keepShape && handle.length === 2) {
    // Corner handles keep a picture's shape: follow the larger change.
    const ratio = el.w / el.h
    if (Math.abs(w - el.w) / el.w > Math.abs(h - el.h) / el.h) h = Math.round(w / ratio)
    else w = Math.round(h * ratio)
    if (handle.includes('w')) x = el.x + el.w - w
    if (handle.includes('n')) y = el.y + el.h - h
  }
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}

/** The text box being typed in: the same box, editable, with the size the fitted text has. */
function EditingText({ el }: { el: TextElement }): ReactNode {
  const ref = useRef<HTMLDivElement>(null)
  const [fontSize, setFontSize] = useState(el.size)
  const store = useSlides.getState()

  useEffect(() => {
    const node = ref.current
    if (!node) return
    node.textContent = el.text
    node.focus()
    // Caret at the end, all selected when the box still has its starting words.
    const range = document.createRange()
    range.selectNodeContents(node)
    if (el.text !== 'Text' && el.text !== 'Double-click to edit') range.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
    // Only on opening; typing updates the store, not the other way round.
  }, [el.id])

  useLayoutEffect(() => {
    // The hidden copy underneath shrinks to fit; type at the size it settled on.
    const fitted = document.querySelector<HTMLElement>(`[data-el="${el.id}"] .cv-text-inner`)
    const size = fitted ? Number.parseFloat(getComputedStyle(fitted).fontSize) : el.size
    if (size && Math.abs(size - fontSize) > 0.5) setFontSize(size)
  })

  return (
    <div
      className="cv-text cv-editing"
      style={{
        left: el.x,
        top: el.y,
        width: el.w,
        height: el.h,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        justifyContent: el.valign === 'top' ? 'flex-start' : el.valign === 'bottom' ? 'flex-end' : 'center',
        padding: el.fill && el.text ? Math.round(Math.min(el.w, el.h) * 0.04) : undefined
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={ref}
        className="cv-text-inner"
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        spellCheck={false}
        style={{
          fontFamily: fontCss(el.font),
          fontSize,
          color: el.colour,
          fontWeight: el.bold ? 700 : 400,
          fontStyle: el.italic ? 'italic' : undefined,
          textDecoration: el.underline ? 'underline' : undefined,
          textTransform: el.uppercase ? 'uppercase' : undefined,
          textAlign: el.align,
          lineHeight: el.lineHeight,
          textShadow: el.shadow ? '0 4px 18px rgba(0,0,0,0.75), 0 2px 4px rgba(0,0,0,0.6)' : undefined,
          outline: 'none',
          caretColor: el.colour
        }}
        onInput={(e) => store.updateElements([el.id], { text: (e.currentTarget as HTMLDivElement).innerText.replace(/\n$/, '') }, `type:${el.id}`)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            store.setEditing(null)
          }
          // Typing stays in the box: arrow keys move the caret, Delete deletes letters.
          e.stopPropagation()
        }}
        onBlur={() => {
          if (useSlides.getState().editingId === el.id) store.setEditing(null)
        }}
      />
    </div>
  )
}

/**
 * The slide being edited, large: click to select, drag to move, pull the
 * handles to resize, double-click text to type. Pictures can be dropped or
 * pasted straight onto it.
 */
export function CanvasEditor({ slide }: { slide: DeckSlide }): ReactNode {
  const selection = useSlides((s) => s.selection)
  const editingId = useSlides((s) => s.editingId)
  const presentBackground = useApp((s) => s.live.background)
  const store = useSlides.getState()
  const outer = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [guides, setGuides] = useState<{ x?: number; y?: number }[]>([])
  const [dropping, setDropping] = useState(false)
  const drag = useRef<Drag | null>(null)

  useLayoutEffect(() => {
    const el = outer.current
    if (!el) return
    const update = (): void => {
      const { width, height } = el.getBoundingClientRect()
      setScale(Math.max(0.05, Math.min((width - 32) / CANVAS_W, (height - 32) / CANVAS_H)))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const selected = slide.elements.filter((e) => selection.includes(e.id))

  const beginDrag = (e: ReactPointerEvent, el: SlideElement, handle?: Handle): void => {
    if (e.button !== 0) return
    e.stopPropagation()
    outer.current?.focus({ preventScroll: true })
    let ids = selection
    if (!handle) {
      if (e.shiftKey || e.ctrlKey) ids = selection.includes(el.id) ? selection.filter((id) => id !== el.id) : [...selection, el.id]
      else if (!selection.includes(el.id)) ids = [el.id]
      store.select(ids)
    }
    const start = slide.elements.filter((x) => (handle ? x.id === el.id : ids.includes(x.id)))
    drag.current = { kind: handle ? 'resize' : 'move', handle, startX: e.clientX, startY: e.clientY, start, key: `drag:${Date.now()}`, moved: false }
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent): void => {
    const d = drag.current
    if (!d || scale === 0) return
    const dx = (e.clientX - d.startX) / scale
    const dy = (e.clientY - d.startY) / scale
    if (!d.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return
    d.moved = true
    if (d.kind === 'move') {
      // Snap the whole selection, using the box around it.
      const minX = Math.min(...d.start.map((s) => s.x)) + dx
      const minY = Math.min(...d.start.map((s) => s.y)) + dy
      const maxX = Math.max(...d.start.map((s) => s.x + s.w)) + dx
      const maxY = Math.max(...d.start.map((s) => s.y + s.h)) + dy
      const snap = e.altKey ? { dx: 0, dy: 0, guides: [] } : snapMove(minX, minY, maxX - minX, maxY - minY)
      setGuides(snap.guides)
      store.edit(
        (deck) => ({
          ...deck,
          slides: deck.slides.map((s) =>
            s.id !== slide.id
              ? s
              : {
                  ...s,
                  elements: s.elements.map((el) => {
                    const from = d.start.find((x) => x.id === el.id)
                    return from ? { ...el, x: Math.round(from.x + dx + snap.dx), y: Math.round(from.y + dy + snap.dy) } : el
                  })
                }
          )
        }),
        d.key
      )
    } else if (d.handle) {
      const from = d.start[0]
      const keepShape = from.kind === 'image' ? !e.shiftKey : e.shiftKey
      store.updateElements([from.id], resized(from, d.handle, dx, dy, keepShape), d.key)
    }
  }

  const endDrag = (): void => {
    drag.current = null
    setGuides([])
  }

  const addDroppedImages = async (files: File[]): Promise<void> => {
    const paths = files.map((f) => window.slides.pathForFile(f)).filter(Boolean)
    const result = await window.slides.importImagePaths(paths)
    if (result.errors.length) toast(result.errors[0])
    await store.addImages(result.files)
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (editingId) return
    const ctrl = e.ctrlKey || e.metaKey
    const key = e.key
    const step = e.shiftKey ? 10 : 1
    const nudge = (x: number, y: number): void => {
      if (selected.length === 0) return
      store.edit(
        (deck) => ({
          ...deck,
          slides: deck.slides.map((s) =>
            s.id !== slide.id ? s : { ...s, elements: s.elements.map((el) => (selection.includes(el.id) ? { ...el, x: el.x + x, y: el.y + y } : el)) }
          )
        }),
        'nudge'
      )
    }
    if (key === 'Delete' || key === 'Backspace') store.removeSelected()
    else if (key === 'ArrowLeft' && selected.length) nudge(-step, 0)
    else if (key === 'ArrowRight' && selected.length) nudge(step, 0)
    else if (key === 'ArrowUp' && selected.length) nudge(0, -step)
    else if (key === 'ArrowDown' && selected.length) nudge(0, step)
    else if (key === 'Escape' && selection.length) store.select([])
    else if (ctrl && key.toLowerCase() === 'a') store.select(slide.elements.map((el) => el.id))
    else if (ctrl && key.toLowerCase() === 'd') store.duplicateSelected()
    else if ((key === 'Enter' || key === 'F2') && selected.length === 1 && selected[0].kind === 'text') store.setEditing(selected[0].id)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const copyToClipboard = (data: DataTransfer): void => {
    store.copySelected()
    data.setData(ELEMENTS_MIME, '1')
    data.setData('text/plain', selected.map((el) => (el.kind === 'text' ? el.text : '')).filter(Boolean).join('\n\n'))
  }

  const editing = slide.elements.find((el): el is TextElement => el.id === editingId && el.kind === 'text')
  const handleSize = 10 / (scale || 1)

  return (
    <div
      ref={outer}
      className={`cv-editor ${dropping ? 'dropping' : ''}`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={() => {
        store.select([])
        outer.current?.focus({ preventScroll: true })
      }}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onCopy={(e) => {
        if (editingId || selection.length === 0) return
        e.preventDefault()
        copyToClipboard(e.clipboardData)
      }}
      onCut={(e) => {
        if (editingId || selection.length === 0) return
        e.preventDefault()
        copyToClipboard(e.clipboardData)
        store.removeSelected()
      }}
      onPaste={(e) => {
        if (editingId) return
        e.preventDefault()
        const images = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'))
        if (images.length) {
          void (async () => {
            const files: string[] = []
            for (const image of images) {
              const ext = image.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png'
              files.push(await window.slides.saveImage(`pasted.${ext}`, new Uint8Array(await image.arrayBuffer())))
            }
            await store.addImages(files)
          })()
          return
        }
        const text = e.clipboardData.getData('text/plain')
        // Boxes copied here paste as boxes; text copied from elsewhere becomes a new text box.
        if (e.clipboardData.types.includes(ELEMENTS_MIME) || !text.trim()) store.paste()
        else store.addText({ text: text.trim().slice(0, 2000) })
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        setDropping(false)
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        void addDroppedImages([...e.dataTransfer.files])
      }}
    >
      <div
        className="cv-stage"
        style={{ width: CANVAS_W, height: CANVAS_H, transform: `translate(-50%, -50%) scale(${scale})`, visibility: scale ? 'visible' : 'hidden' }}
      >
        <div className="aud">
          <BackgroundView bg={slide.background ?? presentBackground} fallback={defaultTheme.background} still />
        </div>
        <div className="cv">
          {slide.elements.map((el) =>
            el.kind === 'text' ? (
              <div key={el.id} data-el={el.id}>
                <TextBox el={el} hidden={el.id === editingId} />
              </div>
            ) : (
              <ImageBox key={el.id} el={el} />
            )
          )}
          {slide.elements.length === 0 && (
            <div className="cv-hint" style={{ fontSize: 34 }}>
              Add text or a picture with the buttons above, or drop a picture here.
            </div>
          )}
        </div>
        {/* Hit areas and selection on top, so a picture never hides a text box from the mouse. */}
        <div className="cv-hits">
          {slide.elements.map((el) => (
            <div
              key={el.id}
              className={`cv-hit ${selection.includes(el.id) ? 'selected' : ''}`}
              style={{
                left: el.x,
                top: el.y,
                width: el.w,
                height: el.h,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                borderWidth: 2 / (scale || 1),
                display: el.id === editingId ? 'none' : undefined
              }}
              onPointerDown={(e) => beginDrag(e, el)}
              onDoubleClick={(e) => {
                e.stopPropagation()
                if (el.kind === 'text') store.setEditing(el.id)
              }}
            >
              {el.kind === 'text' && !el.text.trim() && !el.fill && (
                <span className="cv-placeholder" style={{ fontSize: Math.min(64, el.size) }}>
                  Double-click to type
                </span>
              )}
            </div>
          ))}
          {selected.length === 1 &&
            !editingId &&
            HANDLES.map((h) => {
              const el = selected[0]
              const x = h.includes('w') ? el.x : h.includes('e') ? el.x + el.w : el.x + el.w / 2
              const y = h.includes('n') ? el.y : h.includes('s') ? el.y + el.h : el.y + el.h / 2
              return (
                <div
                  key={h}
                  className={`cv-handle h-${h}`}
                  style={{ left: x - handleSize / 2, top: y - handleSize / 2, width: handleSize, height: handleSize, borderWidth: 1.5 / (scale || 1) }}
                  onPointerDown={(e) => beginDrag(e, el, h)}
                />
              )
            })}
          {guides.map((g, i) => (
            <div
              key={i}
              className="cv-guide"
              style={g.x !== undefined ? { left: g.x - 1 / scale, top: 0, width: 2 / scale, height: CANVAS_H } : { top: (g.y ?? 0) - 1 / scale, left: 0, height: 2 / scale, width: CANVAS_W }}
            />
          ))}
        </div>
        {editing && <EditingText key={editing.id} el={editing} />}
      </div>
      {dropping && <div className="drop-hint">Drop pictures to put them on the slide</div>}
    </div>
  )
}
