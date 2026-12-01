import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { dialog, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { newDeckSlide, newImageElement, type Deck } from '@shared/deck'
import { SLIDES_IPC, type PptxMode, type SlidesImportResult } from '@shared/deck-ipc'
import type { Db } from '../db/database'
import { isAudioFile, MEDIA_EXTENSIONS, type MediaStore } from '../media'
import {
  addAudio,
  createSlideFolder,
  deleteSlideFolder,
  deleteSlideItem,
  duplicateDeck,
  getAudio,
  getDeck,
  getSlideLibrary,
  moveSlideFolder,
  moveSlideItem,
  renameSlideFolder,
  renameSlideItem,
  saveDeck,
  setAudioDuration
} from './database'
import { exportWithPowerPoint, powerPointAvailable } from './powerpoint'
import { readPptx } from './pptx'

const MAX_PPTX_BYTES = 500 * 1024 * 1024

export function registerSlidesIpc(db: Db, media: MediaStore, operator: () => BrowserWindow | null, inUse: (file: string) => boolean): void {
  const fromOperator = (event: IpcMainInvokeEvent): boolean => {
    const win = operator()
    return !!win && event.sender === win.webContents
  }
  /** Changes: only the operator window may make them. */
  const write = <A extends unknown[], R>(channel: string, fn: (...args: A) => R): void => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!fromOperator(event)) throw new Error('Not allowed')
      return fn(...(args as A))
    })
  }
  const folder = (v: unknown): string | null => (v ? String(v) : null)

  ipcMain.handle(SLIDES_IPC.library, () => getSlideLibrary(db))
  ipcMain.handle(SLIDES_IPC.deckGet, (_e, id: string) => getDeck(db, String(id)))
  ipcMain.handle(SLIDES_IPC.audioGet, (_e, id: string) => getAudio(db, String(id)))
  ipcMain.handle(SLIDES_IPC.powerPoint, () => powerPointAvailable())
  write(SLIDES_IPC.deckSave, (deck: Deck) => {
    const before = getDeck(db, String(deck?.id ?? ''))
    const saved = saveDeck(db, deck)
    // Pictures taken off the slides are deleted once nothing else shows them.
    if (before) {
      const now = new Set(saved.slides.flatMap((s) => s.elements.map((e) => (e.kind === 'image' ? e.file : ''))))
      for (const s of saved.slides) if (s.background && 'file' in s.background) now.add(s.background.file)
      for (const s of before.slides) {
        for (const e of s.elements) if (e.kind === 'image' && !now.has(e.file)) media.removeAssetIfUnused(e.file, inUse)
        if (s.background && 'file' in s.background && !now.has(s.background.file)) media.removeAssetIfUnused(s.background.file, inUse)
      }
    }
    return saved
  })
  write(SLIDES_IPC.deckDuplicate, (id: string) => duplicateDeck(db, String(id)))
  write(SLIDES_IPC.audioDuration, (id: string, seconds: number) => setAudioDuration(db, String(id), Number(seconds)))
  write(SLIDES_IPC.itemRename, (id: string, name: string) => renameSlideItem(db, String(id), String(name)))
  write(SLIDES_IPC.itemMove, (id: string, folderId: string | null) => moveSlideItem(db, String(id), folder(folderId)))
  write(SLIDES_IPC.itemDelete, (id: string) => {
    for (const file of deleteSlideItem(db, String(id))) media.removeAssetIfUnused(file, inUse)
  })
  write(SLIDES_IPC.folderCreate, (name: string, parentId: string | null) => createSlideFolder(db, String(name), folder(parentId)))
  write(SLIDES_IPC.folderRename, (id: string, name: string) => renameSlideFolder(db, String(id), String(name)))
  write(SLIDES_IPC.folderMove, (id: string, parentId: string | null) => moveSlideFolder(db, String(id), folder(parentId)))
  write(SLIDES_IPC.folderDelete, (id: string) => deleteSlideFolder(db, String(id)))

  write(SLIDES_IPC.pickImport, async () => {
    const win = operator()
    if (!win) return []
    const result = await dialog.showOpenDialog(win, {
      title: 'Import slides and audio',
      buttonLabel: 'Import',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'PowerPoint and audio', extensions: ['pptx', 'ppsx', ...MEDIA_EXTENSIONS.audio] },
        { name: 'PowerPoint (.pptx)', extensions: ['pptx', 'ppsx'] },
        { name: 'Audio', extensions: MEDIA_EXTENSIONS.audio }
      ]
    })
    return result.canceled ? [] : result.filePaths
  })

  write(SLIDES_IPC.importFiles, async (paths: string[], folderId: string | null, mode: PptxMode): Promise<SlidesImportResult> => {
    const result: SlidesImportResult = { added: [], errors: [], warnings: [] }
    for (const path of (Array.isArray(paths) ? paths : []).slice(0, 100).map(String)) {
      const original = basename(path)
      const name = basename(original, extname(original))
      const ext = extname(original).slice(1).toLowerCase()
      try {
        if (isAudioFile(original)) {
          const file = await media.importAsset(path)
          result.added.push(addAudio(db, name, file, folder(folderId)).id)
        } else if (ext === 'pptx' || ext === 'ppsx') {
          const info = await stat(path)
          if (info.size > MAX_PPTX_BYTES) throw new Error('is larger than 500 MB')
          let deck: Deck
          if (mode === 'pictures') {
            const exported = await exportWithPowerPoint(path)
            const slides = exported.pictures.map((p) =>
              newDeckSlide({
                background: { kind: 'colour', colour: '#000000' },
                elements: [newImageElement(media.saveAsset(p.name, p.bytes), { width: exported.width, height: exported.height })]
              })
            )
            // A picture of a 16:9 slide fills the screen exactly.
            for (const s of slides) for (const e of s.elements) Object.assign(e, fitWhole(exported.width, exported.height))
            deck = { id: crypto.randomUUID(), folderId: folder(folderId), name, source: 'pptx-pictures', slides, updatedAt: '' }
          } else {
            const read = readPptx(new Uint8Array(await readFile(path)), (picture, bytes) => {
              try {
                return media.saveAsset(picture, bytes)
              } catch {
                return null
              }
            })
            for (const w of read.warnings) result.warnings.push(`${original}: ${w}`)
            deck = { id: crypto.randomUUID(), folderId: folder(folderId), name, source: 'pptx', slides: read.slides, updatedAt: '' }
          }
          result.added.push(saveDeck(db, deck).id)
        } else if (ext === 'ppt' || ext === 'pps') {
          throw new Error('is an old PowerPoint file. Open it in PowerPoint and save it as .pptx first')
        } else {
          throw new Error('is not a PowerPoint (.pptx) or audio file')
        }
      } catch (error) {
        const message = (error as Error).message
        result.errors.push(/^(is|was) /.test(message) ? `${original} ${message}.` : `${original}: ${message}`)
      }
    }
    return result
  })

  write(SLIDES_IPC.pickImages, async () => {
    const win = operator()
    if (!win) return []
    const result = await dialog.showOpenDialog(win, {
      title: 'Add pictures to the slide',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Pictures', extensions: MEDIA_EXTENSIONS.image }]
    })
    if (result.canceled) return []
    const files: string[] = []
    for (const path of result.filePaths.slice(0, 40)) {
      try {
        files.push(await media.importAsset(path))
      } catch {
        // Not a picture; the others still come in.
      }
    }
    return files
  })

  write(SLIDES_IPC.imagePaths, async (paths: string[]) => {
    const files: string[] = []
    const errors: string[] = []
    for (const path of (Array.isArray(paths) ? paths : []).slice(0, 40).map(String)) {
      try {
        if (isAudioFile(path)) throw new Error('is audio. Import it in the library on the left')
        files.push(await media.importAsset(path))
      } catch (error) {
        errors.push(`${basename(path)} ${(error as Error).message}.`)
      }
    }
    return { files, errors }
  })

  write(SLIDES_IPC.imageSave, (name: string, bytes: Uint8Array) => media.saveAsset(String(name), bytes))
}

/** Position for a slide picture so it fills the canvas, centred when its shape differs. */
function fitWhole(width: number, height: number): { x: number; y: number; w: number; h: number } {
  const scale = Math.min(1920 / width, 1080 / height)
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  return { x: Math.round((1920 - w) / 2), y: Math.round((1080 - h) / 2), w, h }
}
