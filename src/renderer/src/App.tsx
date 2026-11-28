import { useEffect, type ReactNode } from 'react'
import { BibleWorkspace } from './bible/BibleWorkspace'
import { ModeRail } from './components/ModeRail'
import { TopBar } from './components/TopBar'
import { useApp } from './store'
import { useShortcuts } from './useShortcuts'
import { ComingSoon } from './workspaces/ComingSoon'
import { Present } from './workspaces/Present'
import { Screens } from './workspaces/Screens'

export function App(): ReactNode {
  const mode = useApp((s) => s.mode)
  const init = useApp((s) => s.init)
  useShortcuts()
  useEffect(() => {
    void init()
  }, [init])

  return (
    <div className="app">
      <TopBar />
      <ModeRail />
      <main className="workspace">
        {mode === 'present' && <Present />}
        {mode === 'settings' && <Screens />}
        {mode === 'bible' && <BibleWorkspace />}
        {(mode === 'songs' || mode === 'slides') && <ComingSoon mode={mode} />}
      </main>
    </div>
  )
}
