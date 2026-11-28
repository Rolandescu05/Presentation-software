import type { ReactNode } from 'react'
import { useApp, type Mode } from '../store'
import { Icon } from './Icon'

const modes: { id: Mode; label: string }[] = [
  { id: 'present', label: 'Present' },
  { id: 'songs', label: 'Songs' },
  { id: 'bible', label: 'Bible' },
  { id: 'slides', label: 'Slides' }
]

export function ModeRail(): ReactNode {
  const mode = useApp((s) => s.mode)
  const setMode = useApp((s) => s.setMode)
  const button = (id: Mode, label: string): ReactNode => (
    <button
      key={id}
      className={`rail-button ${mode === id ? 'active' : ''}`}
      onClick={() => setMode(id)}
      aria-current={mode === id ? 'page' : undefined}
    >
      <Icon name={id} size={22} />
      <span>{label}</span>
    </button>
  )
  return (
    <nav className="rail" aria-label="Workspaces">
      {modes.map((m) => button(m.id, m.label))}
      <div className="rail-spacer" />
      {button('settings', 'Settings')}
    </nav>
  )
}
