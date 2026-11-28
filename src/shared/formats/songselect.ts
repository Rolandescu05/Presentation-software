import { emptyParsedSong, type Block, buildSections, type ParsedSong } from './build'
import { parseHeader } from './headers'
import { linesToBlocks } from './plaintext'

export function isSongSelectUsr(text: string): boolean {
  return /^\s*\[File\]/i.test(text) && /SongSelect/i.test(text.slice(0, 400))
}

/** CCLI SongSelect .usr files (an INI-style format). */
export function parseSongSelectUsr(text: string): ParsedSong {
  const song = emptyParsedSong('SongSelect')
  const fields = new Map<string, string>()
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const section = /^\[S A?(\d+)\]/i.exec(line.trim())
    if (section) song.ccliNumber = section[1]
    const kv = /^([A-Za-z]+)=(.*)$/.exec(line)
    if (kv) fields.set(kv[1].toLowerCase(), kv[2])
  }
  song.title = fields.get('title')?.trim() || 'Untitled song'
  song.authors = (fields.get('author') ?? '').split('|').map((a) => a.trim()).filter(Boolean).join(', ')
  song.copyright = (fields.get('copyright') ?? '').split('|').map((a) => a.trim()).filter(Boolean).join(', ')
  song.defaultKey = fields.get('keys')?.split(/[|,]/)[0]?.trim() ?? ''
  const themes = fields.get('themes')
  if (themes) song.tags = themes.split(/\/t|\|/).map((t) => t.trim()).filter(Boolean)

  const names = (fields.get('fields') ?? '').split('/t')
  const words = (fields.get('words') ?? '').split('/t')
  const blocks: Block[] = []
  words.forEach((body, i) => {
    const header = parseHeader(names[i] ?? '') ?? { type: 'verse' as const, number: i + 1, label: names[i] ?? '', repeat: 1 }
    blocks.push({ kind: 'header', header })
    blocks.push(...linesToBlocks(body.split('/n')))
  })
  const { sections, order } = buildSections(blocks)
  song.sections = sections
  song.order = order
  return song
}
