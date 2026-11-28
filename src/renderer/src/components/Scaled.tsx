import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CANVAS } from './slide-theme'

interface ScaledProps {
  children: ReactNode
  className?: string
}

/**
 * Draws children on a fixed 1920x1080 canvas and scales it to the available width.
 * Thumbnails, preview, live monitor and the real outputs all use it.
 */
export function Scaled({ children, className }: ScaledProps): ReactNode {
  const outer = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)

  useLayoutEffect(() => {
    const el = outer.current
    if (!el) return
    const update = (): void => {
      const { width, height } = el.getBoundingClientRect()
      setScale(Math.min(width / CANVAS.width, height / CANVAS.height))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={outer} className={`scaled ${className ?? ''}`}>
      <div
        className="scaled-canvas"
        style={{
          width: CANVAS.width,
          height: CANVAS.height,
          transform: `translate(-50%, -50%) scale(${scale})`,
          visibility: scale > 0 ? 'visible' : 'hidden'
        }}
      >
        {children}
      </div>
    </div>
  )
}
