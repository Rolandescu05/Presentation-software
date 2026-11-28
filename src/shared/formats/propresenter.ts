import { emptyParsedSong, type ParsedSection, type ParsedSong } from './build'
import { parseHeader } from './headers'
import { descendants, parseXml, type XmlElement } from './xml'

export function isProPresenter6(text: string): boolean {
  return /<RVPresentationDocument/i.test(text.slice(0, 4000))
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Plain text from RTF: enough for slide text (paragraphs, unicode and code page escapes). */
export function rtfToText(rtf: string): string {
  const codepage = /\\ansicpg(\d+)/.exec(rtf)?.[1] ?? '1252'
  let decoder: TextDecoder
  try {
    decoder = new TextDecoder(`windows-${codepage}`)
  } catch {
    decoder = new TextDecoder('windows-1252')
  }
  let out = ''
  let depth = 0
  const skipAt: number[] = []
  let ucSkip = 1
  let i = 0
  const skipping = (): boolean => skipAt.length > 0
  while (i < rtf.length) {
    const c = rtf[i]
    if (c === '{') {
      depth++
      // Destination groups that hold no visible text.
      const ahead = rtf.slice(i + 1, i + 14)
      if (!skipping() && /^\\(\*|fonttbl|colortbl|stylesheet|info|expandedcolortbl)/.test(ahead)) skipAt.push(depth)
      i++
    } else if (c === '}') {
      if (skipAt[skipAt.length - 1] === depth) skipAt.pop()
      depth--
      i++
    } else if (c === '\\') {
      const next = rtf[i + 1]
      if (next === "'") {
        const byte = Number.parseInt(rtf.slice(i + 2, i + 4), 16)
        if (!skipping()) out += decoder.decode(new Uint8Array([byte]))
        i += 4
      } else if (next === '\\' || next === '{' || next === '}') {
        if (!skipping()) out += next
        i += 2
      } else if (next === '\n' || next === '\r') {
        if (!skipping()) out += '\n'
        i += 2
      } else {
        const m = /^\\([a-z]+)(-?\d+)? ?/i.exec(rtf.slice(i))
        if (!m) {
          i += 2
          continue
        }
        const word = m[1]
        const arg = m[2]
        i += m[0].length
        if (skipping()) continue
        if (word === 'par' || word === 'line') out += '\n'
        else if (word === 'tab') out += ' '
        else if (word === 'uc') ucSkip = Number(arg ?? 1)
        else if (word === 'u' && arg) {
          let code = Number(arg)
          if (code < 0) code += 65536
          out += String.fromCharCode(code)
          // Skip the fallback character(s) after \uN.
          for (let k = 0; k < ucSkip && i < rtf.length; k++) {
            if (rtf[i] === '\\' && rtf[i + 1] === "'") i += 4
            else i++
          }
        }
      }
    } else {
      if (!skipping() && c !== '\r' && c !== '\n') out += c
      i++
    }
  }
  return out
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function slideText(slide: XmlElement): string {
  for (const el of descendants(slide, 'RVTextElement')) {
    const plain = descendants(el, 'NSString').find((s) => s.attrs.rvXMLIvarName === 'PlainText')
    const plainText = plain?.children.find((c) => c.type === 'text')
    if (plainText && plainText.type === 'text' && plainText.text.trim()) {
      return new TextDecoder('utf-8').decode(base64ToBytes(plainText.text)).trim()
    }
    const rtfNode = descendants(el, 'NSString').find((s) => s.attrs.rvXMLIvarName === 'RTFData')
    const rtfText = rtfNode?.children.find((c) => c.type === 'text')
    const rtf = el.attrs.RTFData ?? (rtfText && rtfText.type === 'text' ? rtfText.text : '')
    if (rtf) return rtfToText(new TextDecoder('latin1').decode(base64ToBytes(rtf)))
  }
  return ''
}

/** ProPresenter 6 documents (.pro6). Slide groups become sections. */
export function parseProPresenter6(text: string): ParsedSong {
  const song = emptyParsedSong('ProPresenter 6')
  const doc = descendants(parseXml(text), 'RVPresentationDocument')[0]
  song.title = doc?.attrs.CCLISongTitle || doc?.attrs.CCLIDisplay || ''
  song.authors = doc?.attrs.CCLIAuthor ?? ''
  song.copyright = [doc?.attrs.CCLICopyrightYear, doc?.attrs.CCLIPublisher].filter(Boolean).join(' ')
  song.ccliNumber = doc?.attrs.CCLISongNumber ?? ''
  const groupIds: string[] = []
  const sections: ParsedSection[] = []
  for (const group of descendants(doc, 'RVSlideGrouping')) {
    const body = descendants(group, 'RVDisplaySlide')
      .map(slideText)
      .filter(Boolean)
      .join('\n\n')
    if (!body) continue
    const header = parseHeader(group.attrs.name ?? '')
    sections.push({
      type: header?.type ?? 'verse',
      number: header?.number ?? null,
      label: header ? '' : (group.attrs.name ?? ''),
      body
    })
    groupIds.push(group.attrs.uuid ?? '')
  }
  song.sections = sections
  const arrangement = descendants(doc, 'RVSongArrangement')[0]
  const ids = (arrangement?.attrs.groupIDs ?? '').split(',').filter(Boolean)
  const order = ids.map((id) => groupIds.indexOf(id)).filter((i) => i >= 0)
  if (order.length === 0) {
    const nested = descendants(arrangement, 'NSString').map((n) => (n.children[0]?.type === 'text' ? n.children[0].text : ''))
    order.push(...nested.map((id) => groupIds.indexOf(id)).filter((i) => i >= 0))
  }
  song.order = order.length ? order : sections.map((_, i) => i)
  return song
}
