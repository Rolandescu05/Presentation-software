import type { DisplayInfo, Folder, Library, LivePatch, LiveState, OutputConfig, OutputStatus, Song } from './types'

/** IPC channel names, shared by main, preload and renderer. */
export const IPC = {
  libraryGet: 'library:get',
  songGet: 'song:get',
  songSave: 'song:save',
  songDelete: 'song:delete',
  songDuplicate: 'song:duplicate',
  songMove: 'song:move',
  songsImport: 'songs:import',
  folderCreate: 'folder:create',
  folderRename: 'folder:rename',
  folderDelete: 'folder:delete',
  mediaSave: 'media:save',
  fileSaveText: 'file:save-text',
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
  /** Create or update a song; returns it as saved. */
  saveSong(song: Song): Promise<Song>
  deleteSong(id: string): Promise<void>
  duplicateSong(id: string): Promise<Song | null>
  moveSong(id: string, folderId: string): Promise<void>
  /** Save imported songs in one transaction; returns their ids. */
  importSongs(songs: Song[]): Promise<string[]>
  createFolder(name: string, parentId: string | null): Promise<Folder>
  renameFolder(id: string, name: string): Promise<void>
  deleteFolder(id: string): Promise<void>
  /** Copy an image into the library's media folder; returns the stored file name. */
  saveMedia(name: string, bytes: Uint8Array): Promise<string>
  /** Ask where to save, then write the text. False when cancelled. */
  saveTextFile(suggestedName: string, text: string): Promise<boolean>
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
