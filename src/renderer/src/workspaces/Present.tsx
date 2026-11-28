import type { ReactNode } from 'react'
import { MonitorPanel } from './MonitorPanel'
import { SlideGrid } from './SlideGrid'

/** The slides of the item picked in the service (on the right), with preview and live on the right. */
export function Present(): ReactNode {
  return (
    <div className="present">
      <SlideGrid />
      <MonitorPanel />
    </div>
  )
}
