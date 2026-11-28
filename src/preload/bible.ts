import { ipcRenderer, webUtils } from 'electron'
import { BIBLE_IPC, type BibleApi } from '@shared/bible/ipc'

export const bibleApi: BibleApi = {
  list: () => ipcRenderer.invoke(BIBLE_IPC.list),
  pickImport: () => ipcRenderer.invoke(BIBLE_IPC.importPick),
  importPaths: (paths) => ipcRenderer.invoke(BIBLE_IPC.importPaths, paths),
  commitImport: (token, meta) => ipcRenderer.invoke(BIBLE_IPC.importCommit, token, meta),
  cancelImport: (token) => ipcRenderer.invoke(BIBLE_IPC.importCancel, token),
  update: (id, meta) => ipcRenderer.invoke(BIBLE_IPC.update, id, meta),
  remove: (id) => ipcRenderer.invoke(BIBLE_IPC.remove, id),
  reorder: (ids) => ipcRenderer.invoke(BIBLE_IPC.reorder, ids),
  passage: (ids, reference) => ipcRenderer.invoke(BIBLE_IPC.passage, ids, reference),
  verseCounts: (id, book) => ipcRenderer.invoke(BIBLE_IPC.verseCounts, id, book),
  search: (id, text) => ipcRenderer.invoke(BIBLE_IPC.search, id, text),
  getPrefs: () => ipcRenderer.invoke(BIBLE_IPC.getPrefs),
  setPrefs: (prefs) => ipcRenderer.invoke(BIBLE_IPC.setPrefs, prefs),
  pathForFile: (file) => webUtils.getPathForFile(file)
}
