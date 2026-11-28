import type { DisplayInfo, Library, LivePatch, LiveState, OutputConfig, OutputStatus, Song } from './types'

/** IPC channel names, shared by main, preload and renderer. */
export const IPC = {
  libraryGet: 'library:get',
  songGet: 'song:get',
  displaysList: 'displays:list',
  displaysChanged: 'displays:changed',
  displaysIdentify: 'displays:identify',
  outputsGetConfig: 'outputs:get-config',
  outputsSetConfig: 'outputs:set-config',
  outputsStatus: 'outputs:status',
  liveGet: 'live:get',
  livePatch: 'live:patch',
  liveChanged: 'live:changed',
  appInfo: 'app:info'
} as const

export interface AppInfo {
  name: string
  version: string
  dataPath: string
}

/** The API the preload script exposes as window.api in the operator window. */
export interface OperatorApi {
  appInfo(): Promise<AppInfo>
  getLibrary(): Promise<Library>
  getSong(id: string): Promise<Song | null>
  listDisplays(): Promise<DisplayInfo[]>
  identifyDisplays(): Promise<void>
  getOutputConfig(): Promise<OutputConfig>
  setOutputConfig(config: OutputConfig): Promise<OutputStatus[]>
  getOutputStatus(): Promise<OutputStatus[]>
  getLive(): Promise<LiveState>
  patchLive(patch: LivePatch): Promise<LiveState>
  onLiveChanged(listener: (state: LiveState) => void): () => void
  onDisplaysChanged(listener: (displays: DisplayInfo[], status: OutputStatus[]) => void): () => void
}

/** The smaller API the output windows get: they only listen and render. */
export interface OutputApi {
  getLive(): Promise<LiveState>
  onLiveChanged(listener: (state: LiveState) => void): () => void
}
