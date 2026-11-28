import type { ReactNode } from 'react'
import { BackgroundsTray } from './BackgroundsTray'
import { MonitorPanel } from './MonitorPanel'
import { SlideGrid } from './SlideGrid'

/** The slides of the item picked in the service, the backgrounds under them, and preview and live on the right. */
export function Present(): ReactNode {
  return (
    <div className="present">
      <div className="present-main">
        <SlideGrid />
        <BackgroundsTray />
      </div>
      <MonitorPanel />
    </div>
  )
}
