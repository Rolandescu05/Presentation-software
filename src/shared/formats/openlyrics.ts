import type { SectionType, Song } from '../types'
import { emptyParsedSong, type ParsedSection, type ParsedSong } from './build'
import { child, children, descendants, encodeEntities, parseXml, textOf, type XmlElement } from './xml'

const CODE_TO_TYPE: Record<string, SectionType> = {
  v: 'verse',
  c: 'chorus',
  b: 'bridge',
  p: 'prechorus',
  i: 'intro',
  e: 'ending',
  o: 'outro',
  t: 'tag',
  l: 'interlude',
  n: 'instrumental'
}

const TYPE_TO_CODE: Record<SectionType, string> = {
  verse: 'v',
  chorus: 'c',
  bridge: 'b',
  prechorus: 'p',
  intro: 'i',
  ending: 'e',
  outro: 'o',
  tag: 't',
  interlude: 'l',
  instrumental: 'n'
}

const STRUCTURE: Record<string, string> = { maj: '', major: '', min: 'm', minor: 'm', dom7: '7', min7: 'm7', maj7: 'maj7', dim: 'dim', aug: 'aug' }

function chordName(el: XmlElement): string {
  if (el.attrs.name) return el.attrs.name
  const root = el.attrs.root ?? ''
  const structure = el.attrs.structure ?? ''
  const bass = el.attrs.bass ? `/${el.attrs.bass}` : ''
  return root + (STRUCTURE[structure] ?? structure) + bass
}

/** Lyric text of one <lines> element with [chords] and line breaks. */
function linesText(el: XmlElement): string {
  let out = ''
  const walk = (node: XmlElement): void => {
    for (const c of node.children) {
      if (c.type === 'text') out += c.text.replace(/\s*\n\s*/g, ' ')
      else if (c.name === 'br') out += '\n'
      else if (c.name === 'comment') continue
      else if (c.name === 'chord') {
        out += `[${chordName(c)}]`
        walk(c)
      } else walk(c)
    }
  }
  walk(el)
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
}

function verseBody(verse: XmlElement): string {
  // Old OpenLyrics (0.7) used one <line> per line.
  const blocks = children(verse, 'lines').map((lines) => {
    const old = children(lines, 'line')
    return old.length ? old.map(linesText).filter(Boolean).join('\n') : linesText(lines)
  })
  return blocks.filter(Boolean).join('\n\n')
}

export function isOpenLyrics(text: string): boolean {
  return /<song[^>]+openlyrics/i.test(text.slice(0, 2000))
}

/** OpenLyrics XML, the open format used by OpenLP, OpenSong exports and others. */
export function parseOpenLyrics(text: string): ParsedSong {
  const song = emptyParsedSong('OpenLyrics')
  const doc = parseXml(text)
  const root = child(doc, 'song')
  const props = child(root, 'properties')
  song.title = textOf(child(child(props, 'titles'), 'title')).trim() || 'Untitled song'
  song.authors = children(child(props, 'authors'), 'author')
    .map((a) => textOf(a).trim())
    .filter((a, i, all) => a && all.indexOf(a) === i)
    .join(', ')
  song.copyright = textOf(child(props, 'copyright')).trim()
  song.ccliNumber = textOf(child(props, 'ccliNo')).trim()
  song.defaultKey = textOf(child(props, 'key')).trim()
  song.tempo = Number.parseInt(textOf(child(props, 'tempo')), 10) || null
  song.tags = children(child(props, 'themes'), 'theme').map((t) => textOf(t).trim()).filter(Boolean)

  const verses = descendants(child(root, 'lyrics'), 'verse')
  const lang = verses.find((v) => v.attrs.lang)?.attrs.lang ?? ''
  song.language = lang.slice(0, 2).toLowerCase()
  const names: string[] = []
  const sections: ParsedSection[] = []
  for (const verse of verses) {
    if (lang && verse.attrs.lang && verse.attrs.lang !== lang) continue
    const name = (verse.attrs.name ?? `v${sections.length + 1}`).toLowerCase()
    const body = verseBody(verse)
    if (!body) continue
    const match = /^([a-z]+?)(\d*)([a-z]?)$/.exec(name)
    const code = match?.[1] ?? 'v'
    const type = CODE_TO_TYPE[code] ?? CODE_TO_TYPE[code[0]] ?? 'verse'
    const number = match?.[2] ? Number(match[2]) : null
    const existing = names.indexOf(name)
    if (existing >= 0) {
      sections[existing].body += `\n\n${body}`
      continue
    }
    names.push(name)
    sections.push({ type, number, label: CODE_TO_TYPE[code] || CODE_TO_TYPE[code[0]] ? '' : (verse.attrs.name ?? ''), body })
  }
  song.sections = sections

  const verseOrder = textOf(child(props, 'verseOrder')).trim().toLowerCase()
  const order: number[] = []
  for (const name of verseOrder.split(/\s+/).filter(Boolean)) {
    const exact = names.indexOf(name)
    if (exact >= 0) {
      order.push(exact)
      continue
    }
    // "v1" when the file has parts "v1a" and "v1b".
    names.forEach((n, i) => {
      if (new RegExp(`^${name.replace(/[^a-z0-9]/g, '')}[a-z]$`).test(n)) order.push(i)
    })
  }
  song.order = order.length ? order : sections.map((_, i) => i)
  if (verseOrder && order.length === 0) song.warnings.push('The verse order did not match any section, so sections are in file order.')
  return song
}

function linesXml(paragraph: string): string {
  return paragraph
    .split('\n')
    .map((line) =>
      line
        .split(/(\[[^\]\n]*\])/)
        .map((part) => (/^\[.*\]$/.test(part) ? `<chord name="${encodeEntities(part.slice(1, -1).trim())}"/>` : encodeEntities(part)))
        .join('')
    )
    .join('<br/>')
}

/** Write a song as OpenLyrics 0.9 XML. */
export function toOpenLyrics(song: Song, appName: string, now = new Date()): string {
  const names = new Map<string, string>()
  const used = new Set<string>()
  for (const s of song.sections) {
    let name = TYPE_TO_CODE[s.type] + (s.number ?? '')
    if (used.has(name)) {
      let n = (s.number ?? 1) + 1
      while (used.has(TYPE_TO_CODE[s.type] + n)) n++
      name = TYPE_TO_CODE[s.type] + n
    }
    used.add(name)
    names.set(s.id, name)
  }
  const order = (song.arrangement.length ? song.arrangement : song.sections.map((s) => s.id))
    .map((id) => names.get(id))
    .filter(Boolean)
  const lang = song.language ? ` lang="${encodeEntities(song.language)}"` : ''
  const p: string[] = [`      <titles><title>${encodeEntities(song.title)}</title></titles>`]
  const authors = song.authors.split(/\s*[,;]\s*/).filter(Boolean)
  if (authors.length) p.push(`      <authors>${authors.map((a) => `<author>${encodeEntities(a)}</author>`).join('')}</authors>`)
  if (song.copyright) p.push(`      <copyright>${encodeEntities(song.copyright)}</copyright>`)
  if (song.ccliNumber) p.push(`      <ccliNo>${encodeEntities(song.ccliNumber)}</ccliNo>`)
  if (song.defaultKey) p.push(`      <key>${encodeEntities(song.defaultKey)}</key>`)
  if (song.tempo) p.push(`      <tempo type="bpm">${song.tempo}</tempo>`)
  if (order.length) p.push(`      <verseOrder>${order.join(' ')}</verseOrder>`)
  if (song.tags.length) p.push(`      <themes>${song.tags.map((t) => `<theme>${encodeEntities(t)}</theme>`).join('')}</themes>`)
  const verses = song.sections.map((s) => {
    const lines = s.body
      .replace(/\r\n?/g, '\n')
      .split(/\n\s*\n/)
      .map((para) => para.trim())
      .filter(Boolean)
      .map((para) => `        <lines>${linesXml(para)}</lines>`)
      .join('\n')
    return `    <verse name="${names.get(s.id)}"${lang}>\n${lines}\n    </verse>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9" createdIn="${encodeEntities(appName)}" modifiedIn="${encodeEntities(appName)}" modifiedDate="${now.toISOString().slice(0, 19)}">
  <properties>
${p.join('\n')}
  </properties>
  <lyrics>
${verses.join('\n')}
  </lyrics>
</song>
`
}
