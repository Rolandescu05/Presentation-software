import { sectionLabel } from '../sections'
import type { SectionType, Song } from '../types'
import { buildSections, emptyParsedSong, type Block, type ParsedSong } from './build'
import { parseHeader, sectionTypeFromName, type Header } from './headers'
import { linesToBlocks } from './plaintext'

const ENV: Record<string, SectionType> = {
  verse: 'verse',
  v: 'verse',
  chorus: 'chorus',
  c: 'chorus',
  bridge: 'bridge',
  b: 'bridge',
  tab: 'instrumental',
  t: 'instrumental',
  grid: 'instrumental',
  g: 'instrumental'
}

function envHeader(type: SectionType, label: string): Header {
  const parsed = label ? parseHeader(label, { anyBracketed: true }) : null
  if (parsed) return { ...parsed, type: parsed.label ? type : parsed.type }
  return { type, number: null, label: label && !sectionTypeFromName(label) ? label : '', repeat: 1 }
}

/** ChordPro files (.cho, .chordpro, .chopro, .crd, .pro): {title: ...}, {start_of_chorus}, [G]inline chords. */
export function parseChordPro(text: string): ParsedSong {
  const song = emptyParsedSong('ChordPro')
  const authors: string[] = []
  const blocks: Block[] = []
  let pending: string[] = []
  let inTab = false
  let bookCode = ''
  let bookNumber = ''

  const flushPending = (): void => {
    if (pending.length) blocks.push(...linesToBlocks(pending))
    pending = []
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    if (/^\s*#/.test(line)) continue
    const directive = /^\s*\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}\s*$/.exec(line)
    if (!directive) {
      if (!inTab) pending.push(line)
      continue
    }
    const name = directive[1].toLowerCase()
    const value = (directive[2] ?? '').trim()
    switch (name) {
      case 'title':
      case 't':
        song.title = value
        break
      case 'subtitle':
      case 'st':
        break
      case 'artist':
      case 'composer':
      case 'lyricist':
      case 'author':
        if (value && !authors.includes(value)) authors.push(value)
        break
      case 'copyright':
        song.copyright = value
        break
      case 'ccli':
      case 'ccli_number':
        song.ccliNumber = value.replace(/\D/g, '')
        break
      case 'key':
        song.defaultKey = value
        break
      case 'tempo':
        song.tempo = Number.parseInt(value, 10) || null
        break
      case 'language':
        song.language = value.slice(0, 2).toLowerCase()
        break
      case 'tag':
      case 'keywords':
        song.tags.push(...value.split(/[,;]/).map((t) => t.trim()).filter(Boolean))
        break
      case 'meta': {
        const [key, ...rest] = value.split(/\s+/)
        const v = rest.join(' ')
        if (/^(artist|composer|lyricist|author)$/i.test(key) && v) authors.push(v)
        else if (/^title$/i.test(key)) song.title = v
        else if (/^key$/i.test(key)) song.defaultKey = v
        else if (/^copyright$/i.test(key)) song.copyright = v
        else if (/^songbook$/i.test(key)) bookCode = v.trim()
        else if (/^(number|song_?number)$/i.test(key)) bookNumber = v.trim()
        break
      }
      case 'comment':
      case 'c':
      case 'comment_italic':
      case 'ci':
      case 'comment_box':
      case 'cb':
      case 'highlight': {
        // Many files mark sections with comments: {c: Verse 1}.
        const header = parseHeader(value)
        if (header) {
          flushPending()
          blocks.push({ kind: 'header', header })
        }
        break
      }
      case 'chorus': {
        flushPending()
        const header = value ? parseHeader(value) : null
        blocks.push({ kind: 'repeat', type: 'chorus', number: header?.number ?? null })
        break
      }
      case 'new_page':
      case 'np':
      case 'column_break':
      case 'colb':
        pending.push('')
        break
      default: {
        const env = /^(?:start_of_|so)(\w+)$/.exec(name)
        if (env) {
          flushPending()
          const type = ENV[env[1]] ?? sectionTypeFromName(env[1]) ?? 'verse'
          if (type === 'instrumental' && /^(tab|t|grid|g)$/.test(env[1])) inTab = true
          else blocks.push({ kind: 'header', header: envHeader(type, value) })
          break
        }
        if (/^(?:end_of_|eo)(\w+)$/.test(name)) {
          flushPending()
          inTab = false
        }
      }
    }
  }
  flushPending()

  song.authors = authors.join(', ')
  const { sections, order } = buildSections(blocks)
  song.sections = sections
  song.order = order
  if (!song.title) song.title = 'Untitled song'
  if (bookCode && bookNumber) song.songbook = { code: bookCode, number: bookNumber }
  return song
}

const ENV_NAME: Partial<Record<SectionType, string>> = { verse: 'verse', chorus: 'chorus', bridge: 'bridge' }

/** Write a song as ChordPro, in singing order; a chorus sung again becomes {chorus}. */
export function toChordPro(song: Song): string {
  const out: string[] = [`{title: ${song.title}}`]
  if (song.authors) out.push(`{artist: ${song.authors}}`)
  if (song.defaultKey) out.push(`{key: ${song.defaultKey}}`)
  if (song.tempo) out.push(`{tempo: ${song.tempo}}`)
  if (song.copyright) out.push(`{copyright: ${song.copyright}}`)
  if (song.ccliNumber) out.push(`{ccli: ${song.ccliNumber}}`)
  if (song.language) out.push(`{meta: language ${song.language}}`)
  const byId = new Map(song.sections.map((s) => [s.id, s]))
  const order = song.arrangement.length ? song.arrangement : song.sections.map((s) => s.id)
  const written = new Set<string>()
  for (const id of order) {
    const section = byId.get(id)
    if (!section) continue
    const label = section.label || sectionLabel(section.type, section.number)
    out.push('')
    if (written.has(id) && section.type === 'chorus') {
      out.push(`{chorus: ${label}}`)
      continue
    }
    written.add(id)
    const env = ENV_NAME[section.type]
    if (env) out.push(`{start_of_${env}: ${label}}`)
    else out.push(`{comment: ${label}}`)
    out.push(section.body.replace(/\r\n?/g, '\n').trim())
    if (env) out.push(`{end_of_${env}}`)
  }
  return out.join('\n') + '\n'
}
