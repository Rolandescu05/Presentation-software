import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { dialog, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { unzipSync } from 'fflate'
import { IPC } from '@shared/ipc'
import type { SongbookImportResult, SongbookSource } from '@shared/songbooks'
import { decodeText } from '@shared/text'
import type { Db } from './db/database'
import { importSongbookFiles, isReviewFile, isSongbookSongFile, type SongbookFile } from './db/songbooks'

/** A song file is a few KB; a whole book is a few MB. Larger files are not songs. */
const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_ZIP_BYTES = 200 * 1024 * 1024
const MAX_FILES = 20000

const wanted = (name: string): boolean => isSongbookSongFile(name) || isReviewFile(name)

/** Every song file and review note in a folder and its subfolders. */
async function readFolder(root: string): Promise<SongbookFile[]> {
  const files: SongbookFile[] = []
  const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (files.length >= MAX_FILES) return
      const path = join(dir, entry.name)
      const name = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory() && depth < 5) await walk(path, name, depth + 1)
      else if (entry.isFile() && wanted(entry.name) && (await stat(path)).size <= MAX_FILE_BYTES) {
        files.push({ name, text: decodeText(new Uint8Array(await readFile(path))) })
      }
    }
  }
  await walk(root, '', 0)
  return files
}

async function readZip(path: string): Promise<SongbookFile[]> {
  if ((await stat(path)).size > MAX_ZIP_BYTES) throw new Error('This zip is too large to be a songbook.')
  const entries = unzipSync(new Uint8Array(await readFile(path)), {
    filter: (f) => wanted(f.name) && f.originalSize <= MAX_FILE_BYTES
  })
  return Object.entries(entries)
    .slice(0, MAX_FILES)
    .map(([name, bytes]) => ({ name, text: decodeText(bytes) }))
}

/** "Import songbook": the operator picks a folder or zip of ChordPro files; they are added to the library. */
export function registerSongbooksIpc(db: Db, operator: () => BrowserWindow | null): void {
  const fromOperator = (event: IpcMainInvokeEvent): boolean => {
    const win = operator()
    return !!win && event.sender === win.webContents
  }

  ipcMain.handle(
    IPC.songbooksImport,
    async (event, source: SongbookSource, replace: boolean): Promise<SongbookImportResult | null> => {
      const win = operator()
      if (!fromOperator(event) || !win) return null
      const zip = source === 'zip'
      const picked = await dialog.showOpenDialog(win, {
        title: zip ? 'Choose a songbook zip' : 'Choose the folder with the songbook files',
        buttonLabel: 'Import',
        properties: zip ? ['openFile'] : ['openDirectory'],
        filters: zip ? [{ name: 'Zip', extensions: ['zip'] }] : undefined
      })
      const path = picked.filePaths[0]
      if (picked.canceled || !path) return null
      try {
        const files = zip ? await readZip(path) : await readFolder(path)
        return importSongbookFiles(db, files, { replace: replace === true })
      } catch (err) {
        return { books: [], flagged: [], errors: [err instanceof Error ? err.message : String(err)] }
      }
    }
  )
}
