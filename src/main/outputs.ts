import { BrowserWindow, screen, type Display } from 'electron'
import { APP_NAME } from '@shared/app-info'
import type { OutputConfig, OutputRole, OutputStatus, OutputTarget } from '@shared/types'
import { displayLabel, findDisplay } from './displays'
import { loadPage, lockDown, preloadPath } from './pages'

const ROLE_NAMES: Record<OutputRole, string> = { audience: 'Audience', stage: 'Stage' }
const ROLES: OutputRole[] = ['audience', 'stage']

export const defaultOutputConfig = (): OutputConfig => {
  // First run: Audience goes to the first monitor that is not the main one, Stage stays off.
  const primary = screen.getPrimaryDisplay()
  const other = screen.getAllDisplays().find((d) => d.id !== primary.id)
  const index = other ? screen.getAllDisplays().indexOf(other) : -1
  return {
    audience: other ? { kind: 'display', displayId: other.id, label: displayLabel(other, index) } : { kind: 'off' },
    stage: { kind: 'off' }
  }
}

type Placement =
  | { kind: 'none'; reason: string }
  | { kind: 'window' }
  | { kind: 'display'; display: Display; description: string }

interface OpenOutput {
  win: BrowserWindow
  key: string
}

/** Opens, moves and closes the Audience and Stage windows to match the saved config. */
export class OutputManager {
  private open: Partial<Record<OutputRole, OpenOutput>> = {}
  private reasons: Partial<Record<OutputRole, string>> = {}
  private identifyWindows: BrowserWindow[] = []

  constructor(
    private config: OutputConfig,
    private readonly operator: () => BrowserWindow | null,
    private readonly onChange: () => void
  ) {}

  getConfig(): OutputConfig {
    return this.config
  }

  setConfig(config: OutputConfig): void {
    this.config = config
    this.apply()
  }

  /** Re-apply the config, e.g. after a monitor was plugged in or removed. */
  apply(): void {
    const used = new Set<number>()
    for (const role of ROLES) {
      const placement = this.place(this.config[role], used)
      if (placement.kind === 'display') used.add(placement.display.id)
      this.sync(role, placement)
    }
    this.onChange()
  }

  status(): OutputStatus[] {
    return ROLES.map((role) => {
      const target = this.config[role]
      const isOpen = !!this.open[role]
      let description = 'Off'
      if (target.kind === 'window') description = isOpen ? 'Test window' : 'Test window (closed)'
      if (target.kind === 'display') description = isOpen ? target.label : (this.reasons[role] ?? 'Not connected')
      return { role, open: isOpen, description }
    })
  }

  /** All open output windows, for broadcasting live state. */
  windows(): BrowserWindow[] {
    return Object.values(this.open).map((o) => o!.win)
  }

  closeAll(): void {
    for (const role of ROLES) this.close(role)
    for (const win of this.identifyWindows) if (!win.isDestroyed()) win.close()
  }

  /** Show a big number on every monitor for a few seconds. */
  identify(): void {
    for (const win of this.identifyWindows) if (!win.isDestroyed()) win.close()
    this.identifyWindows = screen.getAllDisplays().map((display, i) => {
      const { x, y, width, height } = display.workArea
      const size = Math.round(Math.min(width, height) * 0.5)
      const win = new BrowserWindow({
        x: Math.round(x + (width - size) / 2),
        y: Math.round(y + (height - size) / 2),
        width: size,
        height: size,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        show: false,
        webPreferences: { preload: preloadPath, sandbox: true, contextIsolation: true }
      })
      lockDown(win)
      win.setIgnoreMouseEvents(true)
      loadPage(win, 'output', { role: 'identify', n: String(i + 1), name: displayLabel(display, i) })
      win.once('ready-to-show', () => win.showInactive())
      setTimeout(() => !win.isDestroyed() && win.close(), 3500)
      return win
    })
  }

  private place(target: OutputTarget, used: Set<number>): Placement {
    if (target.kind === 'off') return { kind: 'none', reason: 'Off' }
    if (target.kind === 'window') return { kind: 'window' }
    const display = findDisplay(target.displayId, target.label)
    if (!display) return { kind: 'none', reason: 'Monitor not connected' }
    if (used.has(display.id)) return { kind: 'none', reason: 'Monitor already used by Audience' }
    const operator = this.operator()
    if (operator && !operator.isDestroyed() && screen.getDisplayMatching(operator.getBounds()).id === display.id) {
      return { kind: 'none', reason: 'Monitor has the control window' }
    }
    return { kind: 'display', display, description: target.label }
  }

  private sync(role: OutputRole, placement: Placement): void {
    if (placement.kind === 'none') {
      this.reasons[role] = placement.reason
      this.close(role)
      return
    }
    delete this.reasons[role]
    const b = placement.kind === 'display' ? placement.display.bounds : null
    const key = b ? `display:${placement.kind === 'display' ? placement.display.id : ''}:${b.x},${b.y},${b.width},${b.height}` : 'window'
    const current = this.open[role]
    if (current && current.key === key && !current.win.isDestroyed()) return
    this.close(role)
    this.open[role] = { win: this.create(role, placement), key }
  }

  private create(role: OutputRole, placement: Placement): BrowserWindow {
    const title = `${APP_NAME} - ${ROLE_NAMES[role]} output`
    const common = {
      title,
      show: false,
      backgroundColor: '#000000',
      autoHideMenuBar: true,
      webPreferences: { preload: preloadPath, sandbox: true, contextIsolation: true, backgroundThrottling: false }
    }
    let win: BrowserWindow
    if (placement.kind === 'display') {
      const { x, y, width, height } = placement.display.bounds
      win = new BrowserWindow({
        ...common,
        x,
        y,
        width,
        height,
        frame: false,
        resizable: false,
        movable: false,
        skipTaskbar: true,
        fullscreen: true
      })
    } else {
      win = new BrowserWindow({ ...common, width: 960, height: 540, minWidth: 320, minHeight: 180 })
      win.setAspectRatio(16 / 9)
    }
    lockDown(win)
    loadPage(win, 'output', { role })
    win.once('ready-to-show', () => {
      if (placement.kind === 'display') {
        // Re-assert position: Windows sometimes opens fullscreen windows on the main monitor.
        win.setBounds(placement.display.bounds)
        win.setFullScreen(true)
      }
      // Inactive, so the operator window keeps the keyboard.
      win.showInactive()
    })
    win.on('closed', () => {
      if (this.open[role]?.win === win) {
        delete this.open[role]
        this.onChange()
      }
    })
    return win
  }

  private close(role: OutputRole): void {
    const current = this.open[role]
    delete this.open[role]
    if (current && !current.win.isDestroyed()) current.win.destroy()
  }
}
