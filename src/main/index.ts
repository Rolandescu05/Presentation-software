import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, screen, type IpcMainInvokeEvent } from 'electron'
import { APP_NAME } from '@shared/app-info'
import { IPC, type AppInfo } from '@shared/ipc'
import type { LivePatch, OutputConfig } from '@shared/types'
import { getLibrary, getSetting, getSong, openDatabase, setSetting, type Db } from './db/database'
import { openBibleDatabase, type BibleDb } from './bible/database'
import { registerBibleIpc } from './bible/ipc'
import { listDisplays } from './displays'
import { LiveStore } from './live'
import { defaultOutputConfig, OutputManager } from './outputs'
import { loadPage, lockDown, preloadPath } from './pages'

app.setName(APP_NAME)
if (process.platform === 'win32') app.setAppUserModelId('app.vespers.desktop')

let operator: BrowserWindow | null = null
let db: Db
let bibleDb: BibleDb
let outputs: OutputManager
const live = new LiveStore()

function createOperatorWindow(): BrowserWindow {
  const win = new BrowserWindow({
    title: APP_NAME,
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 680,
    show: false,
    backgroundColor: '#17191c',
    autoHideMenuBar: true,
    webPreferences: { preload: preloadPath, sandbox: true, contextIsolation: true }
  })
  lockDown(win)
  loadPage(win, 'index')
  win.once('ready-to-show', () => {
    win.maximize()
    win.show()
  })
  // Moving the control window onto a monitor can block an output there, so re-check.
  win.on('moved', () => outputs?.apply())
  win.on('closed', () => {
    operator = null
    outputs.closeAll()
    app.quit()
  })
  return win
}

/** Only the operator window may change what is live or where outputs go. */
function fromOperator(event: IpcMainInvokeEvent): boolean {
  return !!operator && event.sender === operator.webContents
}

function notifyDisplays(): void {
  if (!operator || operator.isDestroyed()) return
  operator.webContents.send(IPC.displaysChanged, listDisplays(operator), outputs.status())
}

function registerIpc(): void {
  ipcMain.handle(IPC.appInfo, (): AppInfo => ({
    name: APP_NAME,
    version: app.getVersion(),
    dataPath: app.getPath('userData')
  }))
  ipcMain.handle(IPC.libraryGet, () => getLibrary(db))
  ipcMain.handle(IPC.songGet, (_e, id: string) => getSong(db, String(id)))
  ipcMain.handle(IPC.displaysList, () => listDisplays(operator))
  ipcMain.handle(IPC.displaysIdentify, () => outputs.identify())
  ipcMain.handle(IPC.outputsGetConfig, () => outputs.getConfig())
  ipcMain.handle(IPC.outputsStatus, () => outputs.status())
  ipcMain.handle(IPC.outputsSetConfig, (event, config: OutputConfig) => {
    if (!fromOperator(event)) return outputs.status()
    setSetting(db, 'outputs', config)
    outputs.setConfig(config)
    return outputs.status()
  })
  ipcMain.handle(IPC.liveGet, () => live.get())
  ipcMain.handle(IPC.livePatch, (event, patch: LivePatch) => {
    if (!fromOperator(event)) return live.get()
    return live.patch(patch)
  })
}

function broadcastLive(): void {
  live.subscribe((state) => {
    const targets = [operator, ...outputs.windows()]
    for (const win of targets) if (win && !win.isDestroyed()) win.webContents.send(IPC.liveChanged, state)
  })
}

function watchDisplays(): void {
  let timer: NodeJS.Timeout | undefined
  const reapply = (): void => {
    // Monitors often report several changes in a row; wait for them to settle.
    clearTimeout(timer)
    timer = setTimeout(() => outputs.apply(), 600)
  }
  screen.on('display-added', reapply)
  screen.on('display-removed', reapply)
  screen.on('display-metrics-changed', reapply)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (operator) {
      if (operator.isMinimized()) operator.restore()
      operator.focus()
    }
  })

  void app.whenReady().then(() => {
    db = openDatabase(join(app.getPath('userData'), 'library.sqlite'))
    const saved = getSetting<OutputConfig | null>(db, 'outputs', null)
    outputs = new OutputManager(saved ?? defaultOutputConfig(), () => operator, notifyDisplays)
    registerIpc()
    bibleDb = openBibleDatabase(join(app.getPath('userData'), 'bibles.sqlite'))
    registerBibleIpc(bibleDb, () => operator)
    broadcastLive()
    operator = createOperatorWindow()
    operator.once('ready-to-show', () => outputs.apply())
    watchDisplays()
  })

  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    db?.close()
    bibleDb?.close()
  })
}
