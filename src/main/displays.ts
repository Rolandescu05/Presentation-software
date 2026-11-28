import { screen, type BrowserWindow, type Display } from 'electron'
import type { DisplayInfo } from '@shared/types'

export function displayLabel(display: Display, index: number): string {
  const name = display.label?.trim()
  return name ? name : `Display ${index + 1}`
}

export function listDisplays(operator: BrowserWindow | null): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id
  const operatorId = operator && !operator.isDestroyed() ? screen.getDisplayMatching(operator.getBounds()).id : null
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: displayLabel(d, i),
    isPrimary: d.id === primaryId,
    hasOperator: d.id === operatorId,
    bounds: d.bounds,
    pixelSize: {
      width: Math.round(d.size.width * d.scaleFactor),
      height: Math.round(d.size.height * d.scaleFactor)
    },
    scaleFactor: d.scaleFactor
  }))
}

/**
 * Find the monitor for a saved assignment. Windows can hand out new display ids
 * after a reboot or a cable swap, so fall back to the monitor's name when it is unique.
 */
export function findDisplay(displayId: number, label: string): Display | undefined {
  const all = screen.getAllDisplays()
  const byId = all.find((d) => d.id === displayId)
  if (byId) return byId
  const byLabel = all.filter((d, i) => displayLabel(d, i) === label)
  return byLabel.length === 1 ? byLabel[0] : undefined
}
