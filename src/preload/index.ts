import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IPC, type OperatorApi } from '@shared/ipc'
import type { DisplayInfo, LiveState, OutputStatus } from '@shared/types'
import { bibleApi } from './bible'
import { slidesApi } from './slides'

const api: OperatorApi = {
  appInfo: () => ipcRenderer.invoke(IPC.appInfo),
  getLibrary: () => ipcRenderer.invoke(IPC.libraryGet),
  getSong: (id) => ipcRenderer.invoke(IPC.songGet, id),
  saveSong: (song) => ipcRenderer.invoke(IPC.songSave, song),
  deleteSong: (id) => ipcRenderer.invoke(IPC.songDelete, id),
  duplicateSong: (id) => ipcRenderer.invoke(IPC.songDuplicate, id),
  moveSong: (id, folderId) => ipcRenderer.invoke(IPC.songMove, id, folderId),
  importSongs: (songs) => ipcRenderer.invoke(IPC.songsImport, songs),
  importSongbook: (source, replace) => ipcRenderer.invoke(IPC.songbooksImport, source, replace),
  createFolder: (name, parentId) => ipcRenderer.invoke(IPC.folderCreate, name, parentId),
  renameFolder: (id, name) => ipcRenderer.invoke(IPC.folderRename, id, name),
  deleteFolder: (id) => ipcRenderer.invoke(IPC.folderDelete, id),
  saveMedia: (name, bytes) => ipcRenderer.invoke(IPC.mediaSave, name, bytes),
  listMedia: () => ipcRenderer.invoke(IPC.mediaList),
  importMedia: () => ipcRenderer.invoke(IPC.mediaImport),
  // Dropped files carry their path only here, in the preload; the main process copies them.
  importMediaFiles: (files) => ipcRenderer.invoke(IPC.mediaImportPaths, files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
  renameMedia: (file, name) => ipcRenderer.invoke(IPC.mediaRename, file, name),
  removeMedia: (file) => ipcRenderer.invoke(IPC.mediaRemove, file),
  saveTextFile: (suggestedName, text) => ipcRenderer.invoke(IPC.fileSaveText, suggestedName, text),
  listDisplays: () => ipcRenderer.invoke(IPC.displaysList),
  identifyDisplays: () => ipcRenderer.invoke(IPC.displaysIdentify),
  getOutputConfig: () => ipcRenderer.invoke(IPC.outputsGetConfig),
  setOutputConfig: (config) => ipcRenderer.invoke(IPC.outputsSetConfig, config),
  getOutputStatus: () => ipcRenderer.invoke(IPC.outputsStatus),
  getLive: () => ipcRenderer.invoke(IPC.liveGet),
  patchLive: (patch) => ipcRenderer.invoke(IPC.livePatch, patch),
  recordSongUse: (songId, serviceId) => ipcRenderer.invoke(IPC.songUsed, songId, serviceId),
  getSongUses: (songId) => ipcRenderer.invoke(IPC.songUses, songId),
  listThemes: () => ipcRenderer.invoke(IPC.themesList),
  saveTheme: (theme) => ipcRenderer.invoke(IPC.themeSave, theme),
  deleteTheme: (id) => ipcRenderer.invoke(IPC.themeDelete, id),
  applyStyleToFolder: (folderId, style) => ipcRenderer.invoke(IPC.folderApplyStyle, folderId, style),
  onLiveChanged: (listener) => {
    const handler = (_e: IpcRendererEvent, state: LiveState): void => listener(state)
    ipcRenderer.on(IPC.liveChanged, handler)
    return () => ipcRenderer.removeListener(IPC.liveChanged, handler)
  },
  listServices: () => ipcRenderer.invoke(IPC.servicesList),
  getService: (id) => ipcRenderer.invoke(IPC.serviceGet, id),
  saveService: (service) => ipcRenderer.invoke(IPC.serviceSave, service),
  deleteService: (id) => ipcRenderer.invoke(IPC.serviceDelete, id),
  getCurrentServiceId: () => ipcRenderer.invoke(IPC.serviceCurrentGet),
  setCurrentServiceId: (id) => ipcRenderer.invoke(IPC.serviceCurrentSet, id),
  exportService: (id) => ipcRenderer.invoke(IPC.serviceExport, id),
  importService: () => ipcRenderer.invoke(IPC.serviceImport),
  onDisplaysChanged: (listener) => {
    const handler = (_e: IpcRendererEvent, displays: DisplayInfo[], status: OutputStatus[]): void =>
      listener(displays, status)
    ipcRenderer.on(IPC.displaysChanged, handler)
    return () => ipcRenderer.removeListener(IPC.displaysChanged, handler)
  }
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('bible', bibleApi)
contextBridge.exposeInMainWorld('slides', slidesApi)
