import type { ReactNode } from 'react'
import { useApp } from '../store'
import { LibraryPanel } from './LibraryPanel'
import { MonitorPanel } from './MonitorPanel'
import { ServicePanel } from './ServicePanel'
import { SidebarSplit } from './SidebarSplit'
import { SlideGrid } from './SlideGrid'

export function Present(): ReactNode {
  const selectedId = useApp((s) => s.selected?.id ?? null)
  const selectSong = useApp((s) => s.selectSong)
  return (
    <div className="present">
      <SidebarSplit top={<ServicePanel />} bottom={<LibraryPanel activeId={selectedId} onOpen={(id) => void selectSong(id)} />} />
      <SlideGrid />
      <MonitorPanel />
    </div>
  )
}
