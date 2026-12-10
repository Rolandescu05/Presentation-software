import { useEffect, type ReactNode } from 'react'
import { BibleWorkspace } from './bible/BibleWorkspace'
import { LookContext } from './components/Background'
import { ContextMenuHost } from './components/ContextMenu'
import { DialogHost } from './components/Dialogs'
import { ModeRail } from './components/ModeRail'
import { TopBar } from './components/TopBar'
import { useService } from './serviceStore'
import { useApp } from './store'
import { SlidesWorkspace } from './slides/SlidesWorkspace'
import { useSlides } from './slides/slidesStore'
import { useShortcuts } from './useShortcuts'
import { Present } from './workspaces/Present'
import { Screens } from './workspaces/Screens'
import { ServicePanel } from './workspaces/ServicePanel'
import { ImportDialog } from './workspaces/songs/ImportDialog'
import { SongbookImportDialog } from './workspaces/songs/SongbookImportDialog'
import { SongsWorkspace } from './workspaces/songs/SongsWorkspace'

export function App(): ReactNode {
  const mode = useApp((s) => s.mode)
  const init = useApp((s) => s.init)
  const look = useApp((s) => s.live.look)
  useShortcuts()
  useEffect(() => {
    void init()
    void useService.getState().load()
    // The service shows names and lengths of slides and audio from the Slides library.
    void useSlides.getState().load()
  }, [init])

  return (
    <LookContext.Provider value={look}>
      <div className="app">
        <TopBar />
        <ModeRail />
        <main className={`workspace ${mode === 'settings' ? '' : 'with-service'}`}>
          <div className="workspace-main">
            {mode === 'present' && <Present />}
            {mode === 'settings' && <Screens />}
            {mode === 'songs' && <SongsWorkspace />}
            {mode === 'bible' && <BibleWorkspace />}
            {mode === 'slides' && <SlidesWorkspace />}
          </div>
          {/* The service stays on the right in every workspace, so songs and passages can be added from anywhere. */}
          {mode !== 'settings' && <ServicePanel />}
        </main>
        <ImportDialog />
        <SongbookImportDialog />
        <ContextMenuHost />
        <DialogHost />
      </div>
    </LookContext.Provider>
  )
}
