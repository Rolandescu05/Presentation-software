import type { ReactNode } from 'react'
import { LibraryPanel } from './LibraryPanel'
import { MonitorPanel } from './MonitorPanel'
import { SlideGrid } from './SlideGrid'

export function Present(): ReactNode {
  return (
    <div className="present">
      <LibraryPanel />
      <SlideGrid />
      <MonitorPanel />
    </div>
  )
}
