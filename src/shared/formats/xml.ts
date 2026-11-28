/**
 * A small XML reader for song files (OpenLyrics, OpenSong). It keeps mixed
 * content in order, which lyric lines with inline <chord/> and <br/> need.
 * It works the same in the main process, the renderer and tests.
 */
export interface XmlElement {
  type: 'element'
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
}

export interface XmlText {
  type: 'text'
  text: string
}

export type XmlNode = XmlElement | XmlText

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole
    }
    return ENTITIES[code.toLowerCase()] ?? whole
  })
}

export function encodeEntities(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Local name without a namespace prefix: "ol:verse" becomes "verse". */
function local(name: string): string {
  const i = name.indexOf(':')
  return i >= 0 ? name.slice(i + 1) : name
}

export function parseXml(source: string): XmlElement {
  const root: XmlElement = { type: 'element', name: '#document', attrs: {}, children: [] }
  const stack: XmlElement[] = [root]
  let i = 0
  const top = (): XmlElement => stack[stack.length - 1]
  while (i < source.length) {
    const lt = source.indexOf('<', i)
    if (lt < 0) {
      top().children.push({ type: 'text', text: decodeEntities(source.slice(i)) })
      break
    }
    if (lt > i) top().children.push({ type: 'text', text: decodeEntities(source.slice(i, lt)) })
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt)
      i = end < 0 ? source.length : end + 3
    } else if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt)
      top().children.push({ type: 'text', text: source.slice(lt + 9, end < 0 ? undefined : end) })
      i = end < 0 ? source.length : end + 3
    } else if (source.startsWith('<?', lt) || source.startsWith('<!', lt)) {
      const end = source.indexOf('>', lt)
      i = end < 0 ? source.length : end + 1
    } else if (source[lt + 1] === '/') {
      const end = source.indexOf('>', lt)
      const name = local(source.slice(lt + 2, end).trim())
      // Pop to the matching element; tolerate badly nested files.
      for (let d = stack.length - 1; d > 0; d--) {
        if (stack[d].name === name) {
          stack.length = d
          break
        }
      }
      i = end < 0 ? source.length : end + 1
    } else {
      // Find the end of the tag, skipping ">" inside quoted attribute values.
      let j = lt + 1
      let quote = ''
      while (j < source.length) {
        const c = source[j]
        if (quote) {
          if (c === quote) quote = ''
        } else if (c === '"' || c === "'") quote = c
        else if (c === '>') break
        j++
      }
      const inner = source.slice(lt + 1, j)
      const selfClosing = inner.endsWith('/')
      const body = selfClosing ? inner.slice(0, -1) : inner
      const nameMatch = /^\s*([^\s/>]+)/.exec(body)
      const element: XmlElement = { type: 'element', name: local(nameMatch?.[1] ?? ''), attrs: {}, children: [] }
      for (const a of body.slice(nameMatch?.[0].length ?? 0).matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
        element.attrs[local(a[1])] = decodeEntities(a[3] ?? a[4] ?? '')
      }
      top().children.push(element)
      if (!selfClosing) stack.push(element)
      i = j + 1
    }
  }
  return root
}

export function children(el: XmlElement | undefined, name: string): XmlElement[] {
  return (el?.children ?? []).filter((c): c is XmlElement => c.type === 'element' && c.name === name)
}

export function child(el: XmlElement | undefined, name: string): XmlElement | undefined {
  return children(el, name)[0]
}

/** Every descendant element with this name, depth first. */
export function descendants(el: XmlElement | undefined, name: string): XmlElement[] {
  const out: XmlElement[] = []
  const walk = (node: XmlElement): void => {
    for (const c of node.children) {
      if (c.type !== 'element') continue
      if (c.name === name) out.push(c)
      walk(c)
    }
  }
  if (el) walk(el)
  return out
}

export function textOf(el: XmlElement | undefined): string {
  if (!el) return ''
  return el.children.map((c) => (c.type === 'text' ? c.text : textOf(c))).join('')
}
