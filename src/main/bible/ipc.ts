import { randomUUID } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { dialog, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { BIBLE_IPC } from '@shared/bible/ipc'
import type { BiblePrefs, BibleReference, ImportMeta, ImportResult } from '@shared/bible/types'
import {
  deleteTranslation,
  getBiblePrefs,
  getPassage,
  getVerseCounts,
  listTranslations,
  reorderTranslations,
  saveTranslation,
  searchVerses,
  setBiblePrefs,
  updateTranslation,
  type BibleDb
} from './database'
import { parseBibleFiles, type ParsedBible } from './import'

/** A large Bible is about 5-15 MB; anything far bigger is probably the wrong file. */
const MAX_FILE_BYTES = 200 * 1024 * 1024

interface Pending {
  bible: ParsedBible
  files: string[]
}

export function registerBibleIpc(db: BibleDb, operator: () => BrowserWindow | null): void {
  const pending = new Map<string, Pending>()
  const fromOperator = (event: IpcMainInvokeEvent): boolean => {
    const win = operator()
    return !!win && event.sender === win.webContents
  }

  async function read(paths: string[]): Promise<ImportResult> {
    try {
      const files = []
      for (const path of paths) {
        const info = await stat(path)
        if (!info.isFile()) return { ok: false, error: `${basename(path)} is a folder. Choose the files inside it, or a zip.` }
        if (info.size > MAX_FILE_BYTES) return { ok: false, error: `${basename(path)} is too large to be a Bible.` }
        files.push({ name: basename(path), bytes: new Uint8Array(await readFile(path)) })
      }
      const bible = parseBibleFiles(files)
      const token = randomUUID()
      pending.clear() // only the latest import is kept waiting
      pending.set(token, { bible, files: paths.map((p) => basename(p)) })
      const firstBook = bible.books[0]
      const firstVerse = firstBook.verses[0]
      return {
        ok: true,
        preview: {
          token,
          format: bible.format,
          files: paths.map((p) => basename(p)),
          name: bible.name,
          abbrev: bible.abbrev,
          language: bible.language,
          copyright: bible.copyright,
          bookCount: bible.books.length,
          verseCount: bible.books.reduce((n, b) => n + b.verses.length, 0),
          sample: `${firstBook.name || firstBook.osis} ${firstVerse.chapter}:${firstVerse.verse}  ${firstVerse.text}`,
          warnings: bible.warnings
        }
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  ipcMain.handle(BIBLE_IPC.list, () => listTranslations(db))

  ipcMain.handle(BIBLE_IPC.importPick, async (event): Promise<ImportResult> => {
    const win = operator()
    if (!fromOperator(event) || !win) return { ok: false, error: null }
    const result = await dialog.showOpenDialog(win, {
      title: 'Import a Bible translation',
      buttonLabel: 'Import',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Bible files (Zefania, OSIS, OpenSong, USFM, zip)', extensions: ['xml', 'osis', 'usfm', 'sfm', 'zip', 'xmm'] },
        { name: 'All files', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return { ok: false, error: null }
    return read(result.filePaths)
  })

  ipcMain.handle(BIBLE_IPC.importPaths, (event, paths: string[]) => {
    if (!fromOperator(event) || !Array.isArray(paths) || paths.length === 0) return { ok: false, error: null }
    return read(paths.map(String))
  })

  ipcMain.handle(BIBLE_IPC.importCommit, (event, token: string, meta: ImportMeta) => {
    const job = pending.get(String(token))
    if (!fromOperator(event) || !job) throw new Error('This import has expired. Choose the file again.')
    pending.delete(String(token))
    return saveTranslation(
      db,
      job.bible,
      {
        name: String(meta.name || job.bible.name),
        abbrev: String(meta.abbrev || job.bible.abbrev),
        language: String(meta.language ?? job.bible.language),
        copyright: String(meta.copyright ?? '')
      },
      job.files.join(', ')
    )
  })

  ipcMain.handle(BIBLE_IPC.importCancel, (_e, token: string) => {
    pending.delete(String(token))
  })

  ipcMain.handle(BIBLE_IPC.update, (event, id: string, meta: Partial<ImportMeta>) =>
    fromOperator(event) ? updateTranslation(db, String(id), meta) : null
  )
  ipcMain.handle(BIBLE_IPC.remove, (event, id: string) => {
    if (fromOperator(event)) deleteTranslation(db, String(id))
  })
  ipcMain.handle(BIBLE_IPC.reorder, (event, ids: string[]) => {
    if (fromOperator(event) && Array.isArray(ids)) reorderTranslations(db, ids.map(String))
  })
  ipcMain.handle(BIBLE_IPC.passage, (_e, ids: string[], reference: BibleReference) =>
    (Array.isArray(ids) ? ids : []).map((id) => getPassage(db, String(id), reference))
  )
  ipcMain.handle(BIBLE_IPC.verseCounts, (_e, id: string, book: string) => getVerseCounts(db, String(id), String(book)))
  ipcMain.handle(BIBLE_IPC.search, (_e, id: string, text: string) => searchVerses(db, String(id), String(text)))
  ipcMain.handle(BIBLE_IPC.getPrefs, () => getBiblePrefs(db))
  ipcMain.handle(BIBLE_IPC.setPrefs, (event, prefs: BiblePrefs) =>
    fromOperator(event) ? setBiblePrefs(db, prefs) : getBiblePrefs(db)
  )
}
