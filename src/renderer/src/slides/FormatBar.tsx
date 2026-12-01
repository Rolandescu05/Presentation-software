import { useState, type ReactNode } from 'react'
import { CANVAS_H, CANVAS_W, SLIDE_FONTS, type DeckSlide, type ImageElement, type SlideElement, type TextElement } from '@shared/deck'
import { Icon } from '../components/Icon'
import { BackgroundPicker } from '../media/BackgroundPicker'
import { useSlides } from './slidesStore'

function ToolButton(props: { icon: string; label: string; on?: boolean; onClick(): void; disabled?: boolean }): ReactNode {
  return (
    <button
      className={`fmt-button ${props.on ? 'on' : ''}`}
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.on}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <Icon name={props.icon} size={15} />
    </button>
  )
}

function TextFormat({ els }: { els: TextElement[] }): ReactNode {
  const store = useSlides.getState()
  const first = els[0]
  const ids = els.map((e) => e.id)
  const set = (patch: Partial<TextElement>, key?: string): void => store.updateElements(ids, patch, key)
  const fonts = SLIDE_FONTS.some((f) => f.id === first.font) ? SLIDE_FONTS : [{ id: first.font, label: first.font, css: '' }, ...SLIDE_FONTS]
  return (
    <>
      <select className="fmt-font" value={first.font} onChange={(e) => set({ font: e.target.value })} aria-label="Font" title="Font">
        {fonts.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
      </select>
      <label className="fmt-size" title="Largest text size. Text shrinks to fit its box.">
        <input
          type="number"
          min={8}
          max={400}
          step={2}
          value={first.size}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (v >= 8 && v <= 400) set({ size: v }, 'size')
          }}
          aria-label="Text size"
        />
      </label>
      <input className="fmt-colour" type="color" value={first.colour} onChange={(e) => set({ colour: e.target.value }, 'colour')} aria-label="Text colour" title="Text colour" />
      <span className="fmt-group">
        <ToolButton icon="bold" label="Bold" on={first.bold} onClick={() => set({ bold: !first.bold })} />
        <ToolButton icon="italic" label="Italic" on={first.italic} onClick={() => set({ italic: !first.italic })} />
        <ToolButton icon="underline" label="Underline" on={first.underline} onClick={() => set({ underline: !first.underline })} />
        <ToolButton icon="uppercase" label="Capital letters" on={first.uppercase} onClick={() => set({ uppercase: !first.uppercase })} />
      </span>
      <span className="fmt-group">
        <ToolButton icon="align-left" label="Align left" on={first.align === 'left'} onClick={() => set({ align: 'left' })} />
        <ToolButton icon="align-center" label="Centre" on={first.align === 'center'} onClick={() => set({ align: 'center' })} />
        <ToolButton icon="align-right" label="Align right" on={first.align === 'right'} onClick={() => set({ align: 'right' })} />
      </span>
      <span className="fmt-group">
        <ToolButton icon="valign-top" label="Text at the top of the box" on={first.valign === 'top'} onClick={() => set({ valign: 'top' })} />
        <ToolButton icon="valign-middle" label="Text in the middle of the box" on={first.valign === 'middle'} onClick={() => set({ valign: 'middle' })} />
        <ToolButton icon="valign-bottom" label="Text at the bottom of the box" on={first.valign === 'bottom'} onClick={() => set({ valign: 'bottom' })} />
      </span>
      <select
        className="fmt-small-select"
        value={String(first.lineHeight)}
        onChange={(e) => set({ lineHeight: Number(e.target.value) })}
        aria-label="Line spacing"
        title="Line spacing"
      >
        {[0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.8, 2].concat([first.lineHeight]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b).map((v) => (
          <option key={v} value={String(v)}>
            {v.toFixed(2).replace(/0$/, '')}×
          </option>
        ))}
      </select>
      <label className="fmt-check" title="A soft shadow behind the letters helps text on pictures">
        <input type="checkbox" checked={first.shadow} onChange={(e) => set({ shadow: e.target.checked })} />
        Shadow
      </label>
      <span className="fmt-fill" title="Colour behind the text box">
        <label className="fmt-check">
          <input type="checkbox" checked={first.fill !== null} onChange={(e) => set({ fill: e.target.checked ? '#000000' : null, fillOpacity: 0.6 })} />
          Box
        </label>
        {first.fill !== null && (
          <>
            <input type="color" value={first.fill} onChange={(e) => set({ fill: e.target.value }, 'fill')} aria-label="Box colour" />
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={first.fillOpacity}
              onChange={(e) => set({ fillOpacity: Number(e.target.value) }, 'fill-opacity')}
              aria-label="How solid the box is"
              title="How solid the box is"
            />
          </>
        )}
      </span>
    </>
  )
}

function ImageFormat({ els }: { els: ImageElement[] }): ReactNode {
  const store = useSlides.getState()
  const first = els[0]
  const ids = els.map((e) => e.id)
  return (
    <>
      <div className="segmented small" role="radiogroup" aria-label="How the picture fills its box">
        {(
          [
            ['contain', 'Whole picture'],
            ['cover', 'Fill box'],
            ['fill', 'Stretch']
          ] as const
        ).map(([fit, label]) => (
          <button key={fit} className={first.fit === fit ? 'on' : ''} role="radio" aria-checked={first.fit === fit} onClick={() => store.updateElements(ids, { fit })}>
            {label}
          </button>
        ))}
      </div>
      <button className="secondary small" onClick={() => store.updateElements(ids, { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, rotation: 0 })} title="Make the picture cover the whole slide">
        Full slide
      </button>
      <label className="fmt-check" title="Rounded corners">
        Corners
        <input type="range" min={0} max={200} step={4} value={first.radius} onChange={(e) => store.updateElements(ids, { radius: Number(e.target.value) }, 'radius')} />
      </label>
    </>
  )
}

/** Shown for any selection: see-through, layer order, copy and delete. */
function CommonFormat({ els }: { els: SlideElement[] }): ReactNode {
  const store = useSlides.getState()
  const ids = els.map((e) => e.id)
  return (
    <>
      <label className="fmt-check" title="See-through">
        <Icon name="show" size={14} />
        <input type="range" min={0.1} max={1} step={0.05} value={els[0].opacity} onChange={(e) => store.updateElements(ids, { opacity: Number(e.target.value) }, 'opacity')} />
      </label>
      <span className="fmt-group">
        <ToolButton icon="to-front" label="Bring to front" onClick={() => store.arrange('front')} />
        <ToolButton icon="to-back" label="Send to back" onClick={() => store.arrange('back')} />
        <ToolButton icon="copy" label="Duplicate (Ctrl+D)" onClick={() => store.duplicateSelected()} />
        <ToolButton icon="trash" label="Delete (Del)" onClick={() => store.removeSelected()} />
      </span>
    </>
  )
}

/**
 * The formatting bar above the slide. It follows the selection: text options
 * for text boxes, picture options for pictures, and the slide's background
 * when nothing is selected.
 */
export function FormatBar({ slide }: { slide: DeckSlide }): ReactNode {
  const selection = useSlides((s) => s.selection)
  const [backgroundOpen, setBackgroundOpen] = useState(false)
  const store = useSlides.getState()
  const els = slide.elements.filter((e) => selection.includes(e.id))
  const texts = els.filter((e): e is TextElement => e.kind === 'text')
  const images = els.filter((e): e is ImageElement => e.kind === 'image')

  return (
    <div className="fmt-wrap">
      <div className="fmt-bar" role="toolbar" aria-label="Format">
        {els.length === 0 ? (
          <>
            <span className="fmt-label">Slide</span>
            <button className={`secondary small ${backgroundOpen ? 'on' : ''}`} onClick={() => setBackgroundOpen(!backgroundOpen)}>
              <Icon name="image" size={14} />
              Background
              <Icon name="chevron-down" size={12} />
            </button>
            <span className="fmt-note">
              {slide.background ? 'This slide has its own background.' : 'The background follows the one picked in Present.'}
            </span>
          </>
        ) : (
          <>
            {texts.length === els.length && <TextFormat els={texts} />}
            {images.length === els.length && <ImageFormat els={images} />}
            <CommonFormat els={els} />
          </>
        )}
      </div>
      {backgroundOpen && els.length === 0 && (
        <div className="fmt-background">
          <BackgroundPicker value={slide.background} onChange={(bg) => store.setBackground(bg)} defaultLabel="Follow Present" />
          <div className="setting-row">
            <button className="secondary small" onClick={() => store.setBackground(slide.background, true)}>
              Use on every slide
            </button>
            <button className="link-button" onClick={() => setBackgroundOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
