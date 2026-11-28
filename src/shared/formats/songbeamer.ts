import { buildSections, emptyParsedSong, type Block, type ParsedSong } from './build'
import { parseHeader } from './headers'
import { linesToBlocks } from './plaintext'

export function isSongBeamer(text: string): boolean {
  return /^\s*#(LangCount|Title|Editor|Version)=/im.test(text.slice(0, 600)) && /^---\s*$/m.test(text)
}

/** SongBeamer .sng files: "#Title=" tags, then slides separated by "---". */
export function parseSongBeamer(text: string): ParsedSong {
  const song = emptyParsedSong('SongBeamer')
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let i = 0
  let verseOrder: string[] = []
  for (; i < lines.length && lines[i].startsWith('#'); i++) {
    const m = /^#([^=]+)=(.*)$/.exec(lines[i])
    if (!m) continue
    const key = m[1].toLowerCase()
    const value = m[2].trim()
    if (key === 'title') song.title = value
    else if (key === 'author' || key === 'melody') song.authors = song.authors && value ? `${song.authors}, ${value}` : song.authors || value
    else if (key === '(c)') song.copyright = value
    else if (key === 'ccli') song.ccliNumber = value
    else if (key === 'key') song.defaultKey = value
    else if (key === 'tempo') song.tempo = Number.parseInt(value, 10) || null
    else if (key === 'verseorder') verseOrder = value.split(',').map((v) => v.trim()).filter(Boolean)
  }
  const blocks: Block[] = []
  const slides = lines.slice(i).join('\n').split(/^-{2,3}\s*$/m)
  for (const slide of slides) {
    const slideLines = slide.split('\n').filter((l, n, all) => l.trim() !== '' || (n > 0 && n < all.length - 1))
    if (slideLines.length === 0) continue
    const header = parseHeader(slideLines[0])
    if (header) blocks.push({ kind: 'header', header })
    blocks.push(...linesToBlocks(header ? slideLines.slice(1) : slideLines))
    blocks.push({ kind: 'paragraph', lines: [] })
  }
  const built = buildSections(blocks)
  song.sections = built.sections
  song.order = built.order
  if (verseOrder.length) {
    const order = verseOrder.flatMap((name) => {
      const h = parseHeader(name)
      const index = h ? song.sections.findIndex((s) => s.type === h.type && s.number === h.number) : -1
      return index >= 0 ? [index] : []
    })
    if (order.length) song.order = order
  }
  return song
}
