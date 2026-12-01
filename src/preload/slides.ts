import { ipcRenderer, webUtils } from 'electron'
import { SLIDES_IPC, type SlidesApi } from '@shared/deck-ipc'

export const slidesApi: SlidesApi = {
  library: () => ipcRenderer.invoke(SLIDES_IPC.library),
  getDeck: (id) => ipcRenderer.invoke(SLIDES_IPC.deckGet, id),
  saveDeck: (deck) => ipcRenderer.invoke(SLIDES_IPC.deckSave, deck),
  duplicateDeck: (id) => ipcRenderer.invoke(SLIDES_IPC.deckDuplicate, id),
  getAudio: (id) => ipcRenderer.invoke(SLIDES_IPC.audioGet, id),
  setAudioDuration: (id, seconds) => ipcRenderer.invoke(SLIDES_IPC.audioDuration, id, seconds),
  rename: (id, name) => ipcRenderer.invoke(SLIDES_IPC.itemRename, id, name),
  move: (id, folderId) => ipcRenderer.invoke(SLIDES_IPC.itemMove, id, folderId),
  remove: (id) => ipcRenderer.invoke(SLIDES_IPC.itemDelete, id),
  createFolder: (name, parentId) => ipcRenderer.invoke(SLIDES_IPC.folderCreate, name, parentId),
  renameFolder: (id, name) => ipcRenderer.invoke(SLIDES_IPC.folderRename, id, name),
  moveFolder: (id, parentId) => ipcRenderer.invoke(SLIDES_IPC.folderMove, id, parentId),
  deleteFolder: (id) => ipcRenderer.invoke(SLIDES_IPC.folderDelete, id),
  pickImport: () => ipcRenderer.invoke(SLIDES_IPC.pickImport),
  importFiles: (paths, folderId, mode) => ipcRenderer.invoke(SLIDES_IPC.importFiles, paths, folderId, mode),
  powerPointAvailable: () => ipcRenderer.invoke(SLIDES_IPC.powerPoint),
  pickImages: () => ipcRenderer.invoke(SLIDES_IPC.pickImages),
  importImagePaths: (paths) => ipcRenderer.invoke(SLIDES_IPC.imagePaths, paths),
  saveImage: (name, bytes) => ipcRenderer.invoke(SLIDES_IPC.imageSave, name, bytes),
  pathForFile: (file) => webUtils.getPathForFile(file)
}
