import { join } from 'node:path'
import type { BrowserWindow } from 'electron'

export const preloadPath = join(__dirname, '../preload/index.js')

/** Load one of the renderer pages, from the dev server or from the built files. */
export function loadPage(win: BrowserWindow, page: 'index' | 'output', query: Record<string, string> = {}): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    const url = new URL(`${devUrl}/${page}.html`)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    void win.loadURL(url.toString())
  } else {
    void win.loadFile(join(__dirname, `../renderer/${page}.html`), { query })
  }
}

/** Block navigation and new windows: the app never browses the web. */
export function lockDown(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
}
