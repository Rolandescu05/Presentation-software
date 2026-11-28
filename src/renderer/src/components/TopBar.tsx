import type { ReactNode } from 'react'
import { APP_NAME } from '@shared/app-info'
import type { OutputStatus } from '@shared/types'
import { useApp } from '../store'

function OutputPill({ status, live }: { status: OutputStatus; live: boolean }): ReactNode {
  const name = status.role === 'audience' ? 'Audience' : 'Stage'
  const state = !status.open ? 'off' : live ? 'live' : 'idle'
  return (
    <div className={`output-pill ${state}`} title={status.description}>
      <span className="output-dot" />
      <span className="output-name">{name}</span>
      <span className="output-desc">{status.description}</span>
    </div>
  )
}

export function TopBar(): ReactNode {
  const live = useApp((s) => s.live)
  const status = useApp((s) => s.outputStatus)
  const toggle = useApp((s) => s.toggle)
  const clearAll = useApp((s) => s.clearAll)
  const showing = !!live.slide && !live.textCleared && !live.black

  return (
    <header className="topbar">
      <div className="wordmark">{APP_NAME}</div>
      <div className="topbar-outputs">
        {status.map((s) => (
          <OutputPill key={s.role} status={s} live={showing || live.logo} />
        ))}
      </div>
      <div className="topbar-actions" role="group" aria-label="Output layers">
        <button
          className={`layer-button ${live.textCleared ? 'on' : ''}`}
          onClick={() => toggle('textCleared')}
          title="Hide the text, keep the background (Esc or F2). Press again to bring it back."
        >
          Clear text <kbd>Esc</kbd>
        </button>
        <button
          className={`layer-button ${live.backgroundCleared ? 'on' : ''}`}
          onClick={() => toggle('backgroundCleared')}
          title="Hide the background, keep the text on black (F3). Press again to bring it back."
        >
          Clear background <kbd>F3</kbd>
        </button>
        <button className={`layer-button ${live.logo ? 'on' : ''}`} onClick={() => toggle('logo')} title="Show the logo screen (L or F4)">
          Logo <kbd>L</kbd>
        </button>
        <button className={`layer-button ${live.black ? 'on' : ''}`} onClick={() => toggle('black')} title="Black out the audience screen (B)">
          Black <kbd>B</kbd>
        </button>
        <button className="layer-button quiet" onClick={clearAll} title="Take everything off the screens: text, background, countdown and logo (Shift+Esc or F1)">
          Clear all <kbd>F1</kbd>
        </button>
      </div>
    </header>
  )
}
