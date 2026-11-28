import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type OperatorApi } from '@shared/ipc'
import type { DisplayInfo, LiveState, OutputStatus } from '@shared/types'
import { bibleApi } from './bible'

const api: OperatorApi = {
  appInfo: () => ipcRenderer.invoke(IPC.appInfo),
  getLibrary: () => ipcRenderer.invoke(IPC.libraryGet),
  getSong: (id) => ipcRenderer.invoke(IPC.songGet, id),
  listDisplays: () => ipcRenderer.invoke(IPC.displaysList),
  identifyDisplays: () => ipcRenderer.invoke(IPC.displaysIdentify),
  getOutputConfig: () => ipcRenderer.invoke(IPC.outputsGetConfig),
  setOutputConfig: (config) => ipcRenderer.invoke(IPC.outputsSetConfig, config),
  getOutputStatus: () => ipcRenderer.invoke(IPC.outputsStatus),
  getLive: () => ipcRenderer.invoke(IPC.liveGet),
  patchLive: (patch) => ipcRenderer.invoke(IPC.livePatch, patch),
  onLiveChanged: (listener) => {
    const handler = (_e: IpcRendererEvent, state: LiveState): void => listener(state)
    ipcRenderer.on(IPC.liveChanged, handler)
    return () => ipcRenderer.removeListener(IPC.liveChanged, handler)
  },
  onDisplaysChanged: (listener) => {
    const handler = (_e: IpcRendererEvent, displays: DisplayInfo[], status: OutputStatus[]): void =>
      listener(displays, status)
    ipcRenderer.on(IPC.displaysChanged, handler)
    return () => ipcRenderer.removeListener(IPC.displaysChanged, handler)
  }
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('bible', bibleApi)
