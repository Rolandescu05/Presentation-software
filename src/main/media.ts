import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { copyFile, stat } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { Readable } from 'node:stream'
import { protocol } from 'electron'
import { MEDIA_SCHEME } from '@shared/slides'
import type { MediaItem } from '@shared/types'
import type { Db } from './db/database'
import { parseRange } from './media-range'

const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp'
}
/** Formats Chromium plays. MP4 (H.264) is what most worship loops come as. */
const VIDEO_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg'
}
const MAX_IMAGE_BYTES = 40 * 1024 * 1024
const MAX_VIDEO_BYTES = 4 * 1024 * 1024 * 1024

export const MEDIA_EXTENSIONS = { image: Object.keys(IMAGE_TYPES), video: Object.keys(VIDEO_TYPES) }

function kindOf(ext: string): 'image' | 'video' | null {
  if (ext in IMAGE_TYPES) return 'image'
  if (ext in VIDEO_TYPES) return 'video'
  return null
}

const extOf = (name: string): string => extname(name).slice(1).toLowerCase()
const storedExt = (ext: string): string => (ext === 'jpeg' ? 'jpg' : ext)

/** Must run before the app is ready, so the scheme can be used for CSS backgrounds and videos. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

interface MediaRow {
  file: string
  name: string
  kind: 'image' | 'video'
  bytes: number
  addedAt: string
}

export type MediaImportResult = { added: MediaItem[]; errors: string[] }

/**
 * Background pictures and videos live in <userData>/media and are served as
 * media://library/<file>. Files are named after their content, so the same
 * picture is kept once; the media table holds the names people gave them.
 */
export class MediaStore {
  constructor(
    private readonly dir: string,
    private readonly db: Db
  ) {
    mkdirSync(dir, { recursive: true })
    this.adoptLooseFiles()
  }

  serve(): void {
    protocol.handle(MEDIA_SCHEME, async (request) => {
      const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
      if (!/^[\w.-]+$/.test(name)) return new Response('Bad media name', { status: 400 })
      const path = join(this.dir, name)
      let size: number
      try {
        size = (await stat(path)).size
      } catch {
        return new Response('Not found', { status: 404 })
      }
      const ext = extOf(name)
      const type = IMAGE_TYPES[ext] ?? VIDEO_TYPES[ext] ?? 'application/octet-stream'
      const range = parseRange(request.headers.get('range'), size)
      if (range === 'invalid') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
      const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' }
      // Answer ranges ourselves: videos need them to seek and to loop smoothly.
      const { start, end } = range ?? { start: 0, end: size - 1 }
      headers['Content-Length'] = String(size === 0 ? 0 : end - start + 1)
      if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
      const body = size === 0 ? null : (Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>)
      return new Response(body, { status: range ? 206 : 200, headers })
    })
  }

  list(): MediaItem[] {
    return this.db
      .prepare('SELECT file, name, kind, bytes, added_at AS addedAt FROM media ORDER BY added_at DESC, name')
      .all() as MediaRow[]
  }

  /** Store an image sent from the window (the song editor's picture button) and list it in the library. */
  save(originalName: string, bytes: Uint8Array): string {
    const ext = extOf(originalName)
    if (!(ext in IMAGE_TYPES)) throw new Error('Choose a JPG, PNG, WebP, GIF or BMP image.')
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error('The image is larger than 40 MB.')
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 20)
    const file = `${hash}.${storedExt(ext)}`
    const path = join(this.dir, file)
    if (!existsSync(path)) writeFileSync(path, bytes)
    this.record(file, basename(originalName, extname(originalName)), 'image', bytes.byteLength)
    return file
  }

  /** Copy picture and video files from disk into the library. Files already there are skipped. */
  async importPaths(paths: string[]): Promise<MediaImportResult> {
    const added: MediaItem[] = []
    const errors: string[] = []
    for (const path of paths.slice(0, 200)) {
      const original = basename(path)
      const ext = extOf(original)
      const kind = kindOf(ext)
      try {
        if (!kind) throw new Error('is not a picture or video the app can show (JPG, PNG, WebP, GIF, MP4, WebM, MOV)')
        const { size, isFile } = await stat(path).then((s) => ({ size: s.size, isFile: s.isFile() }))
        if (!isFile) throw new Error('is not a file')
        if (kind === 'image' && size > MAX_IMAGE_BYTES) throw new Error('is larger than 40 MB')
        if (kind === 'video' && size > MAX_VIDEO_BYTES) throw new Error('is larger than 4 GB')
        const hash = await hashFile(path)
        const file = `${hash}.${storedExt(ext)}`
        const target = join(this.dir, file)
        if (!existsSync(target)) await copyFile(path, target)
        this.record(file, basename(original, extname(original)), kind, size)
        added.push(this.get(file)!)
      } catch (error) {
        errors.push(`${original} ${(error as Error).message}`)
      }
    }
    return { added, errors }
  }

  rename(file: string, name: string): void {
    const clean = name.trim().slice(0, 200)
    if (clean) this.db.prepare('UPDATE media SET name = ? WHERE file = ?').run(clean, file)
  }

  /**
   * Take a picture or video out of the library. The file itself stays when a
   * song or the logo screen still uses it, so nothing on screen breaks.
   */
  remove(file: string, inUse: (file: string) => boolean): void {
    this.db.prepare('DELETE FROM media WHERE file = ?').run(file)
    if (/^[\w.-]+$/.test(file) && !inUse(file)) {
      try {
        unlinkSync(join(this.dir, file))
      } catch {
        // Already gone, or open in another program: it is out of the library either way.
      }
    }
  }

  private get(file: string): MediaItem | undefined {
    return this.db.prepare('SELECT file, name, kind, bytes, added_at AS addedAt FROM media WHERE file = ?').get(file) as
      | MediaRow
      | undefined
  }

  private record(file: string, name: string, kind: 'image' | 'video', bytes: number): void {
    // Adding a file that is already there keeps its first name.
    this.db
      .prepare('INSERT INTO media (file, name, kind, bytes) VALUES (?, ?, ?, ?) ON CONFLICT(file) DO NOTHING')
      .run(file, name.slice(0, 200) || file, kind, bytes)
  }

  /** Pictures saved before the library existed (song backgrounds) are listed too. */
  private adoptLooseFiles(): void {
    const known = new Set(this.list().map((m) => m.file))
    for (const file of readdirSync(this.dir)) {
      if (known.has(file) || !/^[\w.-]+$/.test(file)) continue
      const kind = kindOf(extOf(file))
      if (!kind) continue
      this.record(file, kind === 'image' ? 'Picture' : 'Video', kind, statSync(join(this.dir, file)).size)
    }
  }
}

function hashFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex').slice(0, 20)))
  })
}
