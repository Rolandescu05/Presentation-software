/** A byte range of a file, both ends included, as HTTP Range requests use. */
export interface ByteRange {
  start: number
  end: number
}

/**
 * Reads a "Range: bytes=…" header for a file of `size` bytes. Videos need it
 * to seek and loop. Returns null for no range (send the whole file) and
 * 'invalid' for a range outside the file (answer 416). Only one range is served.
 */
export function parseRange(header: string | null, size: number): ByteRange | null | 'invalid' {
  if (!header) return null
  const m = /^bytes=(\d*)-(\d*)\s*(?:,.*)?$/.exec(header.trim())
  if (!m || (m[1] === '' && m[2] === '')) return null
  if (size === 0) return 'invalid'
  let start: number
  let end: number
  if (m[1] === '') {
    // "bytes=-500": the last 500 bytes.
    const suffix = Number(m[2])
    if (suffix === 0) return 'invalid'
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(m[1])
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
  }
  if (start >= size || start > end) return 'invalid'
  return { start, end }
}
