import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { net, protocol } from 'electron'
import { MEDIA_SCHEME } from '@shared/slides'

const IMAGE_TYPES = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'])
const MAX_BYTES = 40 * 1024 * 1024

/** Must run before the app is ready, so the scheme can be used for CSS backgrounds. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

/** Background images live in <userData>/media and are served as media://library/<file>. */
export class MediaStore {
  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true })
  }

  serve(): void {
    protocol.handle(MEDIA_SCHEME, (request) => {
      const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
      if (!/^[\w.-]+$/.test(name)) return new Response('Bad media name', { status: 400 })
      return net.fetch(pathToFileURL(join(this.dir, name)).toString())
    })
  }

  /** Store an image under a name made from its content, so the same picture is kept once. */
  save(originalName: string, bytes: Uint8Array): string {
    const ext = /\.([a-z0-9]+)$/i.exec(originalName)?.[1]?.toLowerCase() ?? ''
    if (!IMAGE_TYPES.has(ext)) throw new Error('Choose a JPG, PNG, WebP, GIF or BMP image.')
    if (bytes.byteLength > MAX_BYTES) throw new Error('The image is larger than 40 MB.')
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 20)
    const file = `${hash}.${ext === 'jpeg' ? 'jpg' : ext}`
    const path = join(this.dir, file)
    if (!existsSync(path)) writeFileSync(path, bytes)
    return file
  }
}
