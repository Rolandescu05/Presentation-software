import { join } from 'node:path'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { app, BrowserWindow, dialog, ipcMain, screen, type IpcMainInvokeEvent } from 'electron'
import { APP_NAME } from '@shared/app-info'
import { IPC, type AppInfo, type ServiceImportResult } from '@shared/ipc'
import { SERVICE_FILE_EXTENSION, type Service } from '@shared/service'
import type { LivePatch, OutputConfig, Song, SongStyle, SongTheme } from '@shared/types'
import {
  applyStyleToFolder,
  createFolder,
  deleteFolder,
  deleteSong,
  deleteTheme,
  duplicateSong,
  getLibrary,
  getSetting,
  getSong,
  getSongUses,
  listThemes,
  moveSong,
  openDatabase,
  recordSongUse,
  renameFolder,
  saveSong,
  saveSongs,
  saveTheme,
  setSetting,
  type Db
} from './db/database'
import { deleteService, exportServiceFile, getService, importServiceFile, listServices, saveService } from './db/services'
import { openBibleDatabase, type BibleDb } from './bible/database'
import { registerBibleIpc } from './bible/ipc'
import { listDisplays } from './displays'
import { LiveStore } from './live'
import { MediaStore, registerMediaScheme } from './media'
import { defaultOutputConfig, OutputManager } from './outputs'
import { loadPage, lockDown, preloadPath } from './pages'

app.setName(APP_NAME)
registerMediaScheme()
if (process.platform === 'win32') app.setAppUserModelId('app.vespers.desktop')

let operator: BrowserWindow | null = null
let db: Db
let bibleDb: BibleDb
let outputs: OutputManager
let media: MediaStore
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
  // Library changes: only the operator window may write.
  const write = <A extends unknown[], R>(channel: string, fn: (...args: A) => R): void => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!fromOperator(event)) throw new Error('Not allowed')
      return fn(...(args as A))
    })
  }
  write(IPC.songSave, (song: Song) => saveSong(db, song))
  write(IPC.songDelete, (id: string) => deleteSong(db, String(id)))
  write(IPC.songDuplicate, (id: string) => duplicateSong(db, String(id)))
  write(IPC.songMove, (id: string, folderId: string) => moveSong(db, String(id), String(folderId)))
  write(IPC.songsImport, (songs: Song[]) => saveSongs(db, Array.isArray(songs) ? songs : []))
  write(IPC.folderCreate, (name: string, parentId: string | null) => createFolder(db, String(name), parentId ? String(parentId) : null))
  write(IPC.folderRename, (id: string, name: string) => renameFolder(db, String(id), String(name)))
  write(IPC.folderDelete, (id: string) => deleteFolder(db, String(id)))
  write(IPC.mediaSave, (name: string, bytes: Uint8Array) => media.save(String(name), bytes))
  write(IPC.fileSaveText, async (suggestedName: string, text: string) => {
    if (!operator) return false
    const ext = /\.([a-z0-9]+)$/i.exec(String(suggestedName))?.[1] ?? 'txt'
    const result = await dialog.showSaveDialog(operator, {
      defaultPath: join(app.getPath('documents'), String(suggestedName).replace(/[<>:"/\\|?*]/g, '')),
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
    })
    if (result.canceled || !result.filePath) return false
    await writeFile(result.filePath, String(text), 'utf8')
    return true
  })
  write(IPC.songUsed, (songId: string, serviceId: string | null) =>
    recordSongUse(db, String(songId), serviceId ? String(serviceId).slice(0, 64) : null)
  )
  ipcMain.handle(IPC.songUses, (_e, songId: string) => getSongUses(db, String(songId)))
  ipcMain.handle(IPC.themesList, () => listThemes(db))
  write(IPC.themeSave, (theme: SongTheme) => saveTheme(db, theme))
  write(IPC.themeDelete, (id: string) => deleteTheme(db, String(id)))
  write(IPC.folderApplyStyle, (folderId: string, style: SongStyle) => applyStyleToFolder(db, String(folderId), style))
  ipcMain.handle(IPC.servicesList, () => listServices(db))
  ipcMain.handle(IPC.serviceGet, (_e, id: string) => getService(db, String(id)))
  ipcMain.handle(IPC.serviceCurrentGet, () => getSetting<string | null>(db, 'currentService', null))
  write(IPC.serviceCurrentSet, (id: string) => setSetting(db, 'currentService', String(id)))
  write(IPC.serviceSave, (service: Service) => saveService(db, service))
  write(IPC.serviceDelete, (id: string) => deleteService(db, String(id)))
  write(IPC.serviceExport, async (id: string) => {
    const file = exportServiceFile(db, String(id))
    if (!operator || !file) return false
    const name = file.name.replace(/[<>:"/\\|?*]+/g, '').trim() || 'Service'
    const result = await dialog.showSaveDialog(operator, {
      defaultPath: join(app.getPath('documents'), `${name}.${SERVICE_FILE_EXTENSION}`),
      filters: [{ name: 'Vespers service', extensions: [SERVICE_FILE_EXTENSION] }]
    })
    if (result.canceled || !result.filePath) return false
    await writeFile(result.filePath, file.text, 'utf8')
    return true
  })
  write(IPC.serviceImport, async (): Promise<ServiceImportResult> => {
    if (!operator) return { ok: false, error: null }
    const result = await dialog.showOpenDialog(operator, {
      properties: ['openFile'],
      filters: [{ name: 'Vespers service', extensions: [SERVICE_FILE_EXTENSION, 'json'] }]
    })
    const path = result.filePaths[0]
    if (result.canceled || !path) return { ok: false, error: null }
    if ((await stat(path)).size > 100 * 1024 * 1024) return { ok: false, error: 'This file is too large to be a service.' }
    return importServiceFile(db, await readFile(path, 'utf8'))
  })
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
    media = new MediaStore(join(app.getPath('userData'), 'media'))
    media.serve()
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
