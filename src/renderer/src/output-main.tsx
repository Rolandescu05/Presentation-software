import '@fontsource-variable/noto-sans'
import '@fontsource-variable/source-serif-4'
import './styles/slides.css'
import './styles/output.css'
import { StrictMode, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { emptyLiveState, type LiveState } from '@shared/types'
import { AudienceScreen } from './components/AudienceSlide'
import { Scaled } from './components/Scaled'
import { StageScreen } from './components/StageScreen'

const params = new URLSearchParams(window.location.search)
const role = params.get('role') ?? 'audience'

function useLive(): LiveState {
  const [live, setLive] = useState<LiveState>(emptyLiveState)
  useEffect(() => {
    let latest = -1
    const accept = (state: LiveState): void => {
      if (state.revision < latest) return
      latest = state.revision
      setLive(state)
    }
    const off = window.api.onLiveChanged(accept)
    void window.api.getLive().then(accept)
    return off
  }, [])
  return live
}

function Identify(): ReactNode {
  return (
    <div className="identify">
      <div className="identify-number">{params.get('n')}</div>
      <div className="identify-name">{params.get('name')}</div>
    </div>
  )
}

function Output(): ReactNode {
  const live = useLive()
  return (
    <Scaled className="output-fill">
      {role === 'stage' ? <StageScreen live={live} /> : <AudienceScreen live={live} />}
    </Scaled>
  )
}

document.title = role === 'stage' ? 'Stage output' : role === 'identify' ? 'Identify' : 'Audience output'
document.body.dataset.role = role

createRoot(document.getElementById('root')!).render(
  <StrictMode>{role === 'identify' ? <Identify /> : <Output />}</StrictMode>
)
