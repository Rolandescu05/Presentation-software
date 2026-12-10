import type { Service, ServiceSummary } from './service'
import type { SongbookImportResult, SongbookSource } from './songbooks'
import type {
  DisplayInfo,
  Folder,
  Library,
  LivePatch,
  LiveState,
  MediaItem,
  OutputConfig,
  OutputStatus,
  Song,
  SongStyle,
  SongTheme
} from './types'

/** IPC channel names, shared by main, preload and renderer. */
export const IPC = {
  libraryGet: 'library:get',
  songGet: 'song:get',
  songSave: 'song:save',
  songDelete: 'song:delete',
  songDuplicate: 'song:duplicate',
  songMove: 'song:move',
  songsImport: 'songs:import',
  songbooksImport: 'songbooks:import',
  folderCreate: 'folder:create',
  folderRename: 'folder:rename',
  folderDelete: 'folder:delete',
  mediaSave: 'media:save',
  mediaList: 'media:list',
  mediaImport: 'media:import',
  mediaImportPaths: 'media:import-paths',
  mediaRename: 'media:rename',
  mediaRemove: 'media:remove',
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
  servicesList: 'services:list',
  serviceGet: 'service:get',
  serviceSave: 'service:save',
  serviceDelete: 'service:delete',
  serviceExport: 'service:export',
  serviceImport: 'service:import',
  serviceCurrentGet: 'service:current-get',
  serviceCurrentSet: 'service:current-set',
  songUsed: 'song:used',
  songUses: 'song:uses',
  themesList: 'themes:list',
  themeSave: 'theme:save',
  themeDelete: 'theme:delete',
  folderApplyStyle: 'folder:apply-style',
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
  /**
   * Ask for a folder or zip of songbook ChordPro files and add the songs to the library.
   * Numbers already imported are kept unless replace is set. Null when the operator cancelled.
   */
  importSongbook(source: SongbookSource, replace: boolean): Promise<SongbookImportResult | null>
  createFolder(name: string, parentId: string | null): Promise<Folder>
  renameFolder(id: string, name: string): Promise<void>
  deleteFolder(id: string): Promise<void>
  /** Copy an image into the library's media folder; returns the stored file name. */
  saveMedia(name: string, bytes: Uint8Array): Promise<string>
  /** Every background picture and video, newest first. */
  listMedia(): Promise<MediaItem[]>
  /** Ask for pictures and videos, then copy them into the library. */
  importMedia(): Promise<MediaImportResult>
  /** Copy files dropped on the window into the library. */
  importMediaFiles(files: File[]): Promise<MediaImportResult>
  renameMedia(file: string, name: string): Promise<void>
  removeMedia(file: string): Promise<void>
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
  listServices(): Promise<ServiceSummary[]>
  getService(id: string): Promise<Service | null>
  /** Create or update a service; returns it as saved. */
  saveService(service: Service): Promise<Service>
  deleteService(id: string): Promise<void>
  /** The service that was open last time, if any. */
  getCurrentServiceId(): Promise<string | null>
  setCurrentServiceId(id: string): Promise<void>
  /** Ask where to save, then write a .vservice file with the service and its songs. False when cancelled. */
  exportService(id: string): Promise<boolean>
  /** Ask for a .vservice file, add its songs that are missing, and save it as a new service. */
  importService(): Promise<ServiceImportResult>
  /** Note that a song went live. True when it counted as a new use (not a repeat within a few hours). */
  recordSongUse(songId: string, serviceId: string | null): Promise<boolean>
  /** When a song was shown live, the latest first (ISO dates in UTC). */
  getSongUses(songId: string): Promise<string[]>
  listThemes(): Promise<SongTheme[]>
  /** Create or update a theme; returns every theme. */
  saveTheme(theme: SongTheme): Promise<SongTheme[]>
  deleteTheme(id: string): Promise<SongTheme[]>
  /** Give every song in a folder and its subfolders this look; returns how many songs changed. */
  applyStyleToFolder(folderId: string, style: SongStyle): Promise<number>
}

export interface MediaImportResult {
  added: MediaItem[]
  /** One line per file that could not be added, e.g. "notes.docx is not a picture or video…". */
  errors: string[]
}

export type ServiceImportResult =
  | { ok: true; service: Service; addedSongs: number }
  /** error is null when the operator closed the file dialog. */
  | { ok: false; error: string | null }

/** The smaller API the output windows get: they only listen and render. */
export interface OutputApi {
  getLive(): Promise<LiveState>
  onLiveChanged(listener: (state: LiveState) => void): () => void
}
