import type {
  BiblePrefs,
  BibleReference,
  ImportMeta,
  ImportResult,
  Passage,
  SearchHit,
  Translation
} from './types'

/** IPC channel names for the Bible, shared by main, preload and renderer. */
export const BIBLE_IPC = {
  list: 'bible:list',
  importPick: 'bible:import-pick',
  importPaths: 'bible:import-paths',
  importCommit: 'bible:import-commit',
  importCancel: 'bible:import-cancel',
  update: 'bible:update',
  remove: 'bible:remove',
  reorder: 'bible:reorder',
  passage: 'bible:passage',
  verseCounts: 'bible:verse-counts',
  search: 'bible:search',
  getPrefs: 'bible:get-prefs',
  setPrefs: 'bible:set-prefs'
} as const

/** Exposed as window.bible in the operator window. */
export interface BibleApi {
  list(): Promise<Translation[]>
  /** Opens a file dialog and reads the chosen files. Nothing is saved until commitImport. */
  pickImport(): Promise<ImportResult>
  /** Same as pickImport, for files dropped on the window. */
  importPaths(paths: string[]): Promise<ImportResult>
  commitImport(token: string, meta: ImportMeta): Promise<Translation>
  cancelImport(token: string): Promise<void>
  update(id: string, meta: Partial<ImportMeta>): Promise<Translation | null>
  remove(id: string): Promise<void>
  reorder(ids: string[]): Promise<void>
  /** The passage in each translation, in the order given. */
  passage(translationIds: string[], reference: BibleReference): Promise<Passage[]>
  /** The last verse number of each chapter of a book (index 0 is chapter 1). */
  verseCounts(translationId: string, book: string): Promise<number[]>
  search(translationId: string, text: string): Promise<SearchHit[]>
  getPrefs(): Promise<BiblePrefs>
  setPrefs(prefs: BiblePrefs): Promise<BiblePrefs>
  /** The file system path of a dropped file. */
  pathForFile(file: File): string
}
