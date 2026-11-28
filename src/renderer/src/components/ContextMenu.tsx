import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { Icon } from './Icon'

export type MenuItem =
  | {
      label: string
      /** Shown on the right, e.g. "Ctrl+D". */
      hint?: string
      danger?: boolean
      disabled?: boolean
      /** Tick in front, for on/off choices. */
      checked?: boolean
      onSelect?: () => void
      submenu?: MenuItem[]
    }
  | 'divider'
  | { heading: string }

interface MenuState {
  open: { x: number; y: number; items: MenuItem[] } | null
  show(x: number, y: number, items: MenuItem[]): void
  close(): void
}

export const useMenu = create<MenuState>((set) => ({
  open: null,
  show: (x, y, items) => set({ open: { x, y, items } }),
  close: () => set({ open: null })
}))

/** Open a menu at the mouse, or under the focused element when opened from the keyboard. */
export function openMenuAt(event: { clientX: number; clientY: number; currentTarget: EventTarget }, items: MenuItem[]): void {
  let { clientX: x, clientY: y } = event
  if (x === 0 && y === 0) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    x = rect.left + 24
    y = rect.bottom
  }
  useMenu.getState().show(x, y, items)
}

const selectable = (item: MenuItem): item is Extract<MenuItem, { label: string }> =>
  typeof item === 'object' && 'label' in item && !item.disabled

function MenuList({
  items,
  x,
  y,
  depth,
  onDone
}: {
  items: MenuItem[]
  x: number
  y: number
  depth: number
  onDone: () => void
}): ReactNode {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })
  const [active, setActive] = useState(-1)
  const [sub, setSub] = useState<{ index: number; x: number; y: number } | null>(null)

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const nx = x + rect.width > window.innerWidth - 8 ? Math.max(8, depth ? x - rect.width - 200 : window.innerWidth - rect.width - 8) : x
    const ny = y + rect.height > window.innerHeight - 8 ? Math.max(8, window.innerHeight - rect.height - 8) : y
    setPos({ x: nx, y: ny })
    el.focus()
  }, [x, y, depth])

  const openSub = (index: number): void => {
    const el = ref.current?.querySelectorAll<HTMLElement>('[data-index]')[index]
    if (!el) return
    const rect = el.getBoundingClientRect()
    setSub({ index, x: rect.right - 4, y: rect.top - 6 })
  }

  const choose = (index: number): void => {
    const item = items[index]
    if (!selectable(item)) return
    if (item.submenu) {
      openSub(index)
      return
    }
    onDone()
    item.onSelect?.()
  }

  const move = (delta: number): void => {
    for (let step = 1; step <= items.length; step++) {
      const next = (active + delta * step + items.length * 2) % items.length
      if (selectable(items[next])) {
        setActive(next)
        return
      }
    }
  }

  return (
    <>
      <div
        ref={ref}
        className="menu"
        role="menu"
        tabIndex={-1}
        style={{ left: pos.x, top: pos.y }}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') move(1)
          else if (e.key === 'ArrowUp') move(-1)
          else if (e.key === 'Enter' || e.key === ' ') choose(active)
          else if (e.key === 'ArrowRight' && active >= 0) openSub(active)
          else if (e.key === 'Escape' || (e.key === 'ArrowLeft' && depth > 0)) {
            if (depth > 0) setSub(null)
            onDone()
          } else return
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        {items.map((item, i) => {
          if (item === 'divider') return <div key={i} className="menu-divider" role="separator" />
          if ('heading' in item)
            return (
              <div key={i} className="menu-heading">
                {item.heading}
              </div>
            )
          return (
            <button
              key={i}
              data-index={i}
              role="menuitem"
              tabIndex={-1}
              className={`menu-item ${item.danger ? 'danger' : ''} ${active === i ? 'active' : ''}`}
              disabled={item.disabled}
              aria-haspopup={item.submenu ? 'menu' : undefined}
              onMouseEnter={() => {
                setActive(i)
                if (item.submenu) openSub(i)
                else setSub(null)
              }}
              onClick={() => choose(i)}
            >
              <span className="menu-check">{item.checked && <Icon name="check" size={13} />}</span>
              <span className="menu-label">{item.label}</span>
              {item.hint && <span className="menu-hint">{item.hint}</span>}
              {item.submenu && <span className="menu-arrow">
                  <Icon name="chevron-right" size={13} />
                </span>}
            </button>
          )
        })}
      </div>
      {sub && (() => {
        const item = items[sub.index]
        return selectable(item) && item.submenu ? (
          <MenuList items={item.submenu} x={sub.x} y={sub.y} depth={depth + 1} onDone={onDone} />
        ) : null
      })()}
    </>
  )
}

/** Renders the open context menu. Mount once, at the root of the app. */
export function ContextMenuHost(): ReactNode {
  const open = useMenu((s) => s.open)
  const close = useMenu((s) => s.close)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (!(e.target as HTMLElement).closest('.menu')) close()
    }
    const onBlur = (): void => close()
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('blur', onBlur)
    window.addEventListener('resize', onBlur)
    return () => {
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('resize', onBlur)
    }
  }, [open, close])

  if (!open) return null
  return (
    <div className="menu-layer">
      <MenuList key={`${open.x}:${open.y}`} items={open.items} x={open.x} y={open.y} depth={0} onDone={close} />
    </div>
  )
}
