import { useState, type ReactNode } from 'react'
import { Icon } from './Icon'

function readOpen(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(`vespers.dock.${key}`)
    return saved === null ? fallback : saved === 'open'
  } catch {
    return fallback
  }
}

/**
 * A folding section of the right-hand column in Present. Whether it is open
 * is remembered per section; the summary stays visible while it is folded,
 * so a running countdown or a shown stage message is never hidden.
 */
export function DockSection({
  id,
  title,
  summary,
  active = false,
  defaultOpen = true,
  className = '',
  children
}: {
  id: string
  title: string
  summary?: ReactNode
  active?: boolean
  defaultOpen?: boolean
  className?: string
  children: ReactNode
}): ReactNode {
  const [open, setOpen] = useState(() => readOpen(id, defaultOpen))
  const toggle = (): void => {
    setOpen(!open)
    try {
      localStorage.setItem(`vespers.dock.${id}`, open ? 'closed' : 'open')
    } catch {
      // Only a convenience.
    }
  }
  return (
    <section className={`dock-section ${open ? 'open' : ''} ${className}`} aria-label={title}>
      <button className="dock-toggle" onClick={toggle} aria-expanded={open}>
        <Icon name="chevron-down" size={14} className="dock-chev" />
        <h2>{title}</h2>
        {summary && <span className={`dock-summary ${active ? 'active' : ''}`}>{summary}</span>}
      </button>
      {open && <div className="dock-body">{children}</div>}
    </section>
  )
}
