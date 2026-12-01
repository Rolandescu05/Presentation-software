import type { AudioTrack, Deck, SlideFolder, SlideLibrary } from './deck'

/** IPC channel names for the Slides library, shared by main, preload and renderer. */
export const SLIDES_IPC = {
  library: 'slides:library',
  deckGet: 'slides:deck-get',
  deckSave: 'slides:deck-save',
  deckDuplicate: 'slides:deck-duplicate',
  audioGet: 'slides:audio-get',
  audioDuration: 'slides:audio-duration',
  itemRename: 'slides:item-rename',
  itemMove: 'slides:item-move',
  itemDelete: 'slides:item-delete',
  folderCreate: 'slides:folder-create',
  folderRename: 'slides:folder-rename',
  folderMove: 'slides:folder-move',
  folderDelete: 'slides:folder-delete',
  pickImport: 'slides:pick-import',
  importFiles: 'slides:import-files',
  powerPoint: 'slides:powerpoint-available',
  pickImages: 'slides:pick-images',
  imagePaths: 'slides:image-paths',
  imageSave: 'slides:image-save'
} as const

/** How a PowerPoint file comes in. */
export type PptxMode = 'editable' | 'pictures'

export interface SlidesImportResult {
  /** Ids of the new decks and tracks, in the order the files were given. */
  added: string[]
  /** One line per file that could not be imported. */
  errors: string[]
  /** Things left out of PowerPoint files, e.g. charts. */
  warnings: string[]
}

/** Exposed as window.slides in the operator window. */
export interface SlidesApi {
  library(): Promise<SlideLibrary>
  getDeck(id: string): Promise<Deck | null>
  /** Create or update a deck; returns it as saved. */
  saveDeck(deck: Deck): Promise<Deck>
  duplicateDeck(id: string): Promise<Deck | null>
  getAudio(id: string): Promise<AudioTrack | null>
  /** The player measured a track: remember its length for the library. */
  setAudioDuration(id: string, seconds: number): Promise<void>
  rename(id: string, name: string): Promise<void>
  move(id: string, folderId: string | null): Promise<void>
  remove(id: string): Promise<void>
  createFolder(name: string, parentId: string | null): Promise<SlideFolder>
  renameFolder(id: string, name: string): Promise<void>
  moveFolder(id: string, parentId: string | null): Promise<void>
  deleteFolder(id: string): Promise<void>
  /** Ask for PowerPoint and audio files; returns their paths (empty when cancelled). */
  pickImport(): Promise<string[]>
  importFiles(paths: string[], folderId: string | null, mode: PptxMode): Promise<SlidesImportResult>
  /** True when Microsoft PowerPoint is installed, for the exact-look import. */
  powerPointAvailable(): Promise<boolean>
  /** Ask for pictures to put on a slide; returns the stored file names. */
  pickImages(): Promise<string[]>
  /** Pictures dropped on the editor. */
  importImagePaths(paths: string[]): Promise<{ files: string[]; errors: string[] }>
  /** A picture pasted from the clipboard. */
  saveImage(name: string, bytes: Uint8Array): Promise<string>
  /** The file system path of a dropped file. */
  pathForFile(file: File): string
}
