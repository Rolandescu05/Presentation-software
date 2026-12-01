import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { fontCss, type ImageElement, type SlideElement, type TextElement } from '@shared/deck'
import { mediaUrl } from '@shared/slides'

/** Shrinks the text of a box until it fits, never below a third of its size. */
function useFit(el: TextElement, key: string): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const fit = (): void => {
      const inner = box.firstElementChild as HTMLElement | null
      if (!inner) return
      let size = el.size
      inner.style.fontSize = `${size}px`
      if (!el.autoFit) return
      const min = Math.max(8, Math.round(el.size / 3))
      let lo = min
      let hi = size
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        inner.style.fontSize = `${mid}px`
        if (inner.scrollHeight <= box.clientHeight + 1 && inner.scrollWidth <= box.clientWidth + 1) lo = mid
        else hi = mid - 1
      }
      size = lo
      inner.style.fontSize = `${size}px`
    }
    fit()
    let cancelled = false
    void document.fonts.ready.then(() => !cancelled && fit())
    return () => {
      cancelled = true
    }
  }, [key, el.size, el.autoFit])
  return ref
}

function hexToRgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

export function elementFrame(el: SlideElement): CSSProperties {
  return {
    left: el.x,
    top: el.y,
    width: el.w,
    height: el.h,
    opacity: el.opacity,
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined
  }
}

const JUSTIFY = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } as const

export function TextBox({ el, hidden = false }: { el: TextElement; hidden?: boolean }): ReactNode {
  const key = `${el.text}|${el.w}|${el.h}|${el.font}|${el.bold}|${el.italic}|${el.uppercase}|${el.lineHeight}`
  const ref = useFit(el, key)
  return (
    <div
      ref={ref}
      className="cv-text"
      style={{
        ...elementFrame(el),
        justifyContent: JUSTIFY[el.valign],
        background: el.fill ? hexToRgba(el.fill, el.fillOpacity) : undefined,
        borderRadius: el.radius || undefined,
        padding: el.fill && el.text ? Math.round(Math.min(el.w, el.h) * 0.04) : undefined
      }}
    >
      <div
        className="cv-text-inner"
        style={{
          visibility: hidden ? 'hidden' : undefined,
          fontFamily: fontCss(el.font),
          fontSize: el.size,
          color: el.colour,
          fontWeight: el.bold ? 700 : 400,
          fontStyle: el.italic ? 'italic' : undefined,
          textDecoration: el.underline ? 'underline' : undefined,
          textTransform: el.uppercase ? 'uppercase' : undefined,
          textAlign: el.align,
          lineHeight: el.lineHeight,
          textShadow: el.shadow ? '0 4px 18px rgba(0,0,0,0.75), 0 2px 4px rgba(0,0,0,0.6)' : undefined
        }}
      >
        {el.text}
      </div>
    </div>
  )
}

export function ImageBox({ el }: { el: ImageElement }): ReactNode {
  return (
    <img
      className="cv-image"
      src={mediaUrl(el.file)}
      alt=""
      draggable={false}
      style={{ ...elementFrame(el), objectFit: el.fit, borderRadius: el.radius || undefined }}
    />
  )
}

/** The text boxes and pictures of a custom slide, drawn on the 1920x1080 canvas. */
export function CanvasElements({ elements, hideTextOf }: { elements: SlideElement[]; hideTextOf?: string | null }): ReactNode {
  return (
    <div className="cv">
      {elements.map((el) =>
        el.kind === 'text' ? <TextBox key={el.id} el={el} hidden={el.id === hideTextOf} /> : <ImageBox key={el.id} el={el} />
      )}
    </div>
  )
}
