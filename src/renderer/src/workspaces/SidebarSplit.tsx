import { useRef, useState, type ReactNode } from 'react'

const KEY = 'vespers.sidebarSplit'
const MIN = 0.2
const MAX = 0.8

function savedRatio(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return n >= MIN && n <= MAX ? n : 0.5
  } catch {
    return 0.5
  }
}

/** Two panels stacked in the left column with a handle between them to share the height. */
export function SidebarSplit({ top, bottom }: { top: ReactNode; bottom: ReactNode }): ReactNode {
  const [ratio, setRatio] = useState(savedRatio)
  const box = useRef<HTMLDivElement>(null)

  const set = (next: number): void => {
    const clamped = Math.min(MAX, Math.max(MIN, next))
    setRatio(clamped)
    try {
      localStorage.setItem(KEY, String(clamped))
    } catch {
      // Only a convenience.
    }
  }

  return (
    <div className="sidebar-split" ref={box} style={{ gridTemplateRows: `${ratio}fr auto ${1 - ratio}fr` }}>
      {top}
      <div
        className="split-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize service and library"
        aria-valuenow={Math.round(ratio * 100)}
        tabIndex={0}
        onPointerDown={(e) => {
          const rect = box.current?.getBoundingClientRect()
          if (!rect) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const move = (ev: PointerEvent): void => set((ev.clientY - rect.top) / rect.height)
          const up = (): void => {
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', up)
          }
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', up)
        }}
        onDoubleClick={() => set(0.5)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') set(ratio - 0.05)
          else if (e.key === 'ArrowDown') set(ratio + 0.05)
          else return
          e.preventDefault()
          e.stopPropagation()
        }}
      />
      {bottom}
    </div>
  )
}
