import { createContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { backgroundCss, mediaUrl } from '@shared/slides'
import { defaultLook, type Look, type SongBackground } from '@shared/types'

/** The look (logo, fades, scripture reference) every slide surface draws with. */
export const LookContext = createContext<Look>(defaultLook)

interface BackgroundViewProps {
  bg: SongBackground | null
  /** CSS used when bg is null: the theme background. */
  fallback: string
  /** Show a video's first frames as a still picture instead of playing it (thumbnails, previews). */
  still?: boolean
}

/** One background filling its parent: a colour, gradient, picture or looping video. */
export function BackgroundView({ bg, fallback, still = false }: BackgroundViewProps): ReactNode {
  if (bg?.kind === 'video') {
    const src = mediaUrl(bg.file)
    return (
      <div className="bg-view" style={{ background: '#000' }}>
        {still ? (
          // A media fragment shows the frame at one second without playing anything.
          <video className="bg-video" src={`${src}#t=1`} preload="metadata" muted playsInline />
        ) : (
          <video className="bg-video" src={src} autoPlay loop muted playsInline disablePictureInPicture />
        )}
        {bg.dim > 0 && <div className="bg-dim" style={{ opacity: bg.dim }} />}
      </div>
    )
  }
  return <div className="bg-view" style={{ background: bg ? backgroundCss(bg) : fallback }} />
}

interface Layer {
  id: number
  key: string
  node: ReactNode
  leaving: boolean
  /** False for the first content, which shows at once: an output opening mid-service should not fade in. */
  animate: boolean
}

let nextLayerId = 1

/**
 * Cross-fades whenever `itemKey` changes: the new content fades in on top
 * while the old one fades out, then the old one is removed.
 */
export function Crossfade({ itemKey, ms, children, className = '' }: { itemKey: string; ms: number; children: ReactNode; className?: string }): ReactNode {
  const [layers, setLayers] = useState<Layer[]>(() => [{ id: nextLayerId++, key: itemKey, node: null, leaving: false, animate: false }])
  // What the current layer showed at the last commit: that is what fades out.
  const committed = useRef<ReactNode>(children)
  const current = layers[layers.length - 1]
  if (current.key !== itemKey) {
    // Derived state: React renders again straight away with the new layer list.
    const leaving = ms > 0 ? [...layers.filter((l) => l.leaving), { ...current, node: committed.current, leaving: true }] : []
    setLayers([...leaving, { id: nextLayerId++, key: itemKey, node: null, leaving: false, animate: ms > 0 }])
  }

  useLayoutEffect(() => {
    committed.current = children
  })

  useEffect(() => {
    if (!layers.some((l) => l.leaving)) return
    const timer = setTimeout(() => setLayers((ls) => ls.filter((l) => !l.leaving)), ms + 50)
    return () => clearTimeout(timer)
  }, [layers, ms])

  return (
    <>
      {layers.map((l) => (
        <div
          key={l.id}
          className={`fade-layer ${className} ${l.animate ? 'enter' : ''} ${l.leaving ? 'leaving' : ''}`}
          style={{ animationDuration: `${ms}ms`, transitionDuration: `${ms}ms` }}
        >
          {l.leaving ? l.node : children}
        </div>
      ))}
    </>
  )
}
