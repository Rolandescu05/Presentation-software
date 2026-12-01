import { unzipSync } from 'fflate'
import { child, children, parseXml, type XmlElement } from '@shared/formats/xml'
import {
  CANVAS_H,
  CANVAS_W,
  newDeckSlide,
  newTextElement,
  type DeckSlide,
  type ImageElement,
  type SlideElement,
  type TextAlign,
  type TextElement,
  type TextVAlign
} from '@shared/deck'
import type { SongBackground } from '@shared/types'

/**
 * Reads a PowerPoint file (.pptx) into editable slides: text boxes, pictures
 * and backgrounds, placed where they were. Tables, charts, SmartArt and
 * animations are left out, and a warning says so.
 */

export interface PptxResult {
  slides: DeckSlide[]
  warnings: string[]
}

/** Stores a picture from the file and returns its media file name, or null when it cannot be shown. */
export type StoreImage = (name: string, bytes: Uint8Array) => string | null

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'])
const EMU_PER_PT = 12700

interface Part {
  path: string
  xml: XmlElement
  rels: Map<string, string>
}

interface Theme {
  colours: Map<string, string>
  majorFont: string
  minorFont: string
}

/** Placement of a shape on the canvas, after group transforms. */
interface Box {
  x: number
  y: number
  w: number
  h: number
  rot: number
}

type Transform = (b: Box) => Box

const decoder = new TextDecoder('utf-8')

function dirOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/') + 1)
}

/** Resolve "../media/image1.png" against "ppt/slides/". */
function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const parts = (dirOf(base) + target).split('/')
  const out: string[] = []
  for (const p of parts) {
    if (p === '..') out.pop()
    else if (p !== '.' && p !== '') out.push(p)
  }
  return out.join('/')
}

const num = (v: string | undefined, fallback = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

// ---------------------------------------------------------------------------
// Colours

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  const c = (v: number): string => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h /= 6
  return [h, s, l]
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255]
  const hue = (p: number, q: number, t: number): number => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255]
}

const PRESET: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  gray: '#808080',
  grey: '#808080',
  orange: '#ffa500'
}

interface ColourContext {
  theme: Theme
  /** The master's mapping from bg1/tx1... to theme colours. */
  map: Record<string, string>
}

/** The colour inside a fill element (srgbClr, schemeClr...), with its alpha. */
function readColour(holder: XmlElement | undefined, ctx: ColourContext): { hex: string; alpha: number } | null {
  if (!holder) return null
  for (const c of holder.children) {
    if (c.type !== 'element') continue
    let hex: string | null = null
    if (c.name === 'srgbClr' && /^[0-9a-f]{6}$/i.test(c.attrs.val ?? '')) hex = `#${c.attrs.val.toLowerCase()}`
    else if (c.name === 'sysClr') hex = /^[0-9a-f]{6}$/i.test(c.attrs.lastClr ?? '') ? `#${c.attrs.lastClr.toLowerCase()}` : c.attrs.val === 'window' ? '#ffffff' : '#000000'
    else if (c.name === 'prstClr') hex = PRESET[c.attrs.val ?? ''] ?? '#000000'
    else if (c.name === 'schemeClr') {
      const name = ctx.map[c.attrs.val ?? ''] ?? c.attrs.val ?? ''
      hex = ctx.theme.colours.get(name) ?? null
    }
    if (!hex) continue
    let alpha = 1
    let rgb = hexToRgb(hex)
    for (const m of c.children) {
      if (m.type !== 'element') continue
      const v = num(m.attrs.val) / 100000
      if (m.name === 'alpha') alpha = v
      else if (m.name === 'lumMod' || m.name === 'lumOff') {
        const hsl = rgbToHsl(rgb)
        hsl[2] = m.name === 'lumMod' ? hsl[2] * v : hsl[2] + v
        hsl[2] = Math.min(1, Math.max(0, hsl[2]))
        rgb = hslToRgb(hsl)
      } else if (m.name === 'tint') rgb = rgb.map((x) => x + (255 - x) * (1 - v)) as [number, number, number]
      else if (m.name === 'shade') rgb = rgb.map((x) => x * v) as [number, number, number]
    }
    return { hex: rgbToHex(rgb), alpha }
  }
  return null
}

// ---------------------------------------------------------------------------
// Reading the parts of the file

class Package {
  private readonly files: Record<string, Uint8Array>
  private readonly cache = new Map<string, Part | null>()

  constructor(bytes: Uint8Array) {
    try {
      this.files = unzipSync(bytes)
    } catch {
      throw new Error('This file is not a PowerPoint presentation (.pptx). Old .ppt files must be saved as .pptx in PowerPoint first.')
    }
  }

  has(path: string): boolean {
    return path in this.files
  }

  bytes(path: string): Uint8Array | undefined {
    return this.files[path]
  }

  part(path: string): Part | null {
    if (this.cache.has(path)) return this.cache.get(path)!
    const data = this.files[path]
    let part: Part | null = null
    if (data) {
      const xml = parseXml(decoder.decode(data))
      const rels = new Map<string, string>()
      const relsPath = `${dirOf(path)}_rels/${path.slice(path.lastIndexOf('/') + 1)}.rels`
      const relsData = this.files[relsPath]
      if (relsData) {
        for (const rel of children(child(parseXml(decoder.decode(relsData)), 'Relationships'), 'Relationship')) {
          if (rel.attrs.TargetMode === 'External') continue
          rels.set(rel.attrs.Id, resolvePath(path, rel.attrs.Target ?? ''))
        }
      }
      part = { path, xml, rels }
    }
    this.cache.set(path, part)
    return part
  }

  /** The first related part whose path contains `kind`, e.g. the layout of a slide. */
  related(part: Part, kind: string): Part | null {
    for (const target of part.rels.values()) if (target.includes(kind)) return this.part(target)
    return null
  }
}

function readTheme(pkg: Package, master: Part | null): Theme {
  const theme: Theme = { colours: new Map(), majorFont: 'Calibri', minorFont: 'Calibri' }
  const part = master ? pkg.related(master, '/theme') : null
  const root = child(part?.xml, 'theme')
  const elements = child(root, 'themeElements')
  const scheme = child(elements, 'clrScheme')
  for (const c of scheme?.children ?? []) {
    if (c.type !== 'element') continue
    const found = readColour(c, { theme, map: {} })
    if (found) theme.colours.set(c.name, found.hex)
  }
  const fonts = child(elements, 'fontScheme')
  theme.majorFont = child(child(fonts, 'majorFont'), 'latin')?.attrs.typeface || theme.majorFont
  theme.minorFont = child(child(fonts, 'minorFont'), 'latin')?.attrs.typeface || theme.minorFont
  return theme
}

// ---------------------------------------------------------------------------
// Shapes

/** Where a placeholder is and what it looks like on a layout or master. */
interface Placeholder {
  sp: XmlElement
  part: Part
}

function placeholderOf(sp: XmlElement): { type: string; idx: string } | null {
  const nv = child(sp, 'nvSpPr') ?? child(sp, 'nvPicPr')
  const ph = child(child(nv, 'nvPr'), 'ph')
  if (!ph) return null
  return { type: ph.attrs.type ?? 'body', idx: ph.attrs.idx ?? '' }
}

function findPlaceholder(part: Part | null, ph: { type: string; idx: string }): Placeholder | null {
  if (!part) return null
  const tree = child(child(child(part.xml, part.path.includes('slideMaster') ? 'sldMaster' : 'sldLayout'), 'cSld'), 'spTree')
  const shapes = children(tree, 'sp')
  const normal = (t: string): string => (t === 'ctrTitle' ? 'title' : t === 'subTitle' || t === 'obj' ? 'body' : t)
  const byIdx = ph.idx ? shapes.find((s) => placeholderOf(s)?.idx === ph.idx) : undefined
  const byType = shapes.find((s) => normal(placeholderOf(s)?.type ?? '') === normal(ph.type))
  const sp = byIdx ?? byType
  return sp ? { sp, part } : null
}

function readXfrm(sp: XmlElement): Box | null {
  const props = child(sp, 'spPr') ?? child(sp, 'grpSpPr')
  const xfrm = child(props, 'xfrm') ?? child(sp, 'xfrm')
  const off = child(xfrm, 'off')
  const ext = child(xfrm, 'ext')
  if (!off || !ext) return null
  return { x: num(off.attrs.x), y: num(off.attrs.y), w: num(ext.attrs.cx), h: num(ext.attrs.cy), rot: num(xfrm?.attrs.rot) / 60000 }
}

/** Text properties for one paragraph level, collected from most to least specific. */
interface TextStyle {
  size?: number
  colour?: { hex: string; alpha: number }
  bold?: boolean
  italic?: boolean
  underline?: boolean
  font?: string
  align?: TextAlign
  lineSpacing?: number
  bullet?: string
}

const ALIGN: Record<string, TextAlign> = { l: 'left', ctr: 'center', r: 'right', just: 'left', dist: 'center' }

function runProps(rPr: XmlElement | undefined, ctx: ColourContext, style: TextStyle): void {
  if (!rPr) return
  if (rPr.attrs.sz && style.size === undefined) style.size = num(rPr.attrs.sz) / 100
  if (rPr.attrs.b !== undefined && style.bold === undefined) style.bold = rPr.attrs.b === '1' || rPr.attrs.b === 'true'
  if (rPr.attrs.i !== undefined && style.italic === undefined) style.italic = rPr.attrs.i === '1' || rPr.attrs.i === 'true'
  if (rPr.attrs.u !== undefined && style.underline === undefined) style.underline = rPr.attrs.u !== 'none'
  if (style.colour === undefined) {
    const fill = child(rPr, 'solidFill')
    const c = readColour(fill, ctx)
    if (c) style.colour = c
  }
  if (style.font === undefined) {
    const latin = child(rPr, 'latin')?.attrs.typeface
    if (latin) style.font = latin
  }
}

function paragraphProps(pPr: XmlElement | undefined, ctx: ColourContext, style: TextStyle): void {
  if (!pPr) return
  if (pPr.attrs.algn && style.align === undefined) style.align = ALIGN[pPr.attrs.algn]
  const pct = child(child(pPr, 'lnSpc'), 'spcPct')?.attrs.val
  if (pct && style.lineSpacing === undefined) style.lineSpacing = num(pct) / 100000
  if (style.bullet === undefined) {
    if (child(pPr, 'buNone')) style.bullet = ''
    else {
      const ch = child(pPr, 'buChar')?.attrs.char
      if (ch) style.bullet = ch
      else if (child(pPr, 'buAutoNum')) style.bullet = '•'
    }
  }
  runProps(child(pPr, 'defRPr'), ctx, style)
}

/** The level style (lvl1pPr...) inside a list style. */
function levelStyle(list: XmlElement | undefined, level: number): XmlElement | undefined {
  return child(list, `lvl${level + 1}pPr`)
}

interface ShapeContext {
  pkg: Package
  ctx: ColourContext
  theme: Theme
  master: Part | null
  transform: Transform
  scale: number
  store: StoreImage
  warnings: Set<string>
}

/** A placeholder on the layout and the master, from the layout up. */
function inheritedPlaceholders(sc: ShapeContext, part: Part, sp: XmlElement): Placeholder[] {
  const ph = placeholderOf(sp)
  if (!ph) return []
  const chain: Placeholder[] = []
  if (part.path.includes('/slides/')) {
    const layout = sc.pkg.related(part, 'slideLayout')
    const onLayout = findPlaceholder(layout, ph)
    if (onLayout) chain.push(onLayout)
    const onMaster = findPlaceholder(sc.master, ph)
    if (onMaster) chain.push(onMaster)
  } else if (part.path.includes('slideLayout')) {
    const onMaster = findPlaceholder(sc.master, ph)
    if (onMaster) chain.push(onMaster)
  }
  return chain
}

function masterTextStyle(sc: ShapeContext, sp: XmlElement): XmlElement | undefined {
  const styles = child(child(sc.master?.xml, 'sldMaster'), 'txStyles')
  const ph = placeholderOf(sp)
  if (!ph) return child(styles, 'otherStyle')
  return ph.type === 'title' || ph.type === 'ctrTitle' ? child(styles, 'titleStyle') : child(styles, 'bodyStyle')
}

function readText(sc: ShapeContext, part: Part, sp: XmlElement, box: Box, chain: Placeholder[]): TextElement | null {
  const body = child(sp, 'txBody')
  const bodyPr = child(body, 'bodyPr')
  const bodies = [bodyPr, ...chain.map((p) => child(child(p.sp, 'txBody'), 'bodyPr'))]
  const attr = (name: string): string | undefined => bodies.find((b) => b?.attrs[name] !== undefined)?.attrs[name]
  const anchor = attr('anchor')
  const valign: TextVAlign = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top'
  const fontScale = num(child(bodyPr, 'normAutofit')?.attrs.fontScale, 100000) / 100000
  const inset = (name: string, fallback: number): number => num(attr(name), fallback) * sc.scale

  const lists = [child(body, 'lstStyle'), ...chain.map((p) => child(child(p.sp, 'txBody'), 'lstStyle')), masterTextStyle(sc, sp)]
  const lines: string[] = []
  let first: TextStyle | null = null
  for (const p of children(body, 'p')) {
    const pPr = child(p, 'pPr')
    const level = num(pPr?.attrs.lvl)
    let text = ''
    const runs: XmlElement[] = []
    for (const c of p.children) {
      if (c.type !== 'element') continue
      if (c.name === 'r' || c.name === 'fld') {
        text += child(c, 't')?.children.map((t) => (t.type === 'text' ? t.text : '')).join('') ?? ''
        runs.push(c)
      } else if (c.name === 'br') text += '\n'
    }
    const style: TextStyle = {}
    runProps(child(runs.find((r) => (child(r, 't')?.children.length ?? 0) > 0), 'rPr'), sc.ctx, style)
    paragraphProps(pPr, sc.ctx, style)
    runProps(child(p, 'endParaRPr'), sc.ctx, style)
    for (const list of lists) paragraphProps(levelStyle(list, level), sc.ctx, style)
    if (text.trim() && style.bullet) text = `${style.bullet} ${text}`
    lines.push(text)
    if (!first && text.trim()) first = style
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  while (lines.length && !lines[0].trim()) lines.shift()
  const style = first ?? {}
  const text = lines.join('\n')

  // A box fill: the shape's own, or from the placeholder it follows.
  const spPrs = [child(sp, 'spPr'), ...chain.map((p) => child(p.sp, 'spPr'))]
  let fill: { hex: string; alpha: number } | null = null
  for (const spPr of spPrs) {
    if (!spPr) continue
    if (child(spPr, 'noFill')) break
    const solid = child(spPr, 'solidFill')
    if (solid) {
      fill = readColour(solid, sc.ctx)
      break
    }
    const grad = child(spPr, 'gradFill')
    if (grad) {
      fill = readColour(child(child(grad, 'gsLst'), 'gs'), sc.ctx)
      break
    }
  }
  if (!fill && !child(sp, 'spPr')?.children.some((c) => c.type === 'element' && c.name === 'noFill')) {
    // Shapes drawn from the theme's style (not text boxes) get the theme fill colour.
    const ref = child(child(sp, 'style'), 'fillRef')
    if (ref && num(ref.attrs.idx) > 0 && !placeholderOf(sp) && child(child(sp, 'nvSpPr'), 'cNvSpPr')?.attrs.txBox !== '1') {
      fill = readColour(ref, sc.ctx)
    }
  }
  if (!text.trim() && !fill) return null

  const geom = child(child(sp, 'spPr'), 'prstGeom')?.attrs.prst
  const radius = geom === 'roundRect' ? Math.min(box.w, box.h) * 0.16 : geom === 'ellipse' ? Math.min(box.w, box.h) / 2 : 0
  const left = inset('lIns', 91440)
  const right = inset('rIns', 91440)
  const top = inset('tIns', 45720)
  const bottom = inset('bIns', 45720)
  const pad = fill ? 0 : 1
  let font = style.font ?? (placeholderOf(sp)?.type.includes('itle') ? sc.theme.majorFont : sc.theme.minorFont)
  if (font === '+mj-lt') font = sc.theme.majorFont
  if (font === '+mn-lt') font = sc.theme.minorFont
  const textColour = style.colour ??
    readColour(child(child(sp, 'style'), 'fontRef'), sc.ctx) ?? { hex: sc.theme.colours.get(sc.ctx.map.tx1 ?? 'dk1') ?? '#000000', alpha: 1 }
  const sizePt = (style.size ?? 18) * fontScale
  return newTextElement({
    x: Math.round(box.x + left * pad),
    y: Math.round(box.y + top * pad),
    w: Math.max(8, Math.round(box.w - (left + right) * pad)),
    h: Math.max(8, Math.round(box.h - (top + bottom) * pad)),
    rotation: box.rot,
    text,
    font,
    size: Math.max(8, Math.round(sizePt * EMU_PER_PT * sc.scale)),
    colour: textColour.hex,
    bold: style.bold ?? false,
    italic: style.italic ?? false,
    underline: style.underline ?? false,
    align: style.align ?? 'left',
    valign,
    lineHeight: Math.round(Math.min(3, Math.max(0.8, 1.2 * (style.lineSpacing ?? 1))) * 100) / 100,
    fill: fill?.hex ?? null,
    fillOpacity: fill?.alpha ?? 1,
    radius: Math.round(radius),
    autoFit: true
  })
}

function storeImage(sc: ShapeContext, part: Part, embed: string | undefined): string | null {
  const target = embed ? part.rels.get(embed) : undefined
  if (!target) return null
  const ext = target.slice(target.lastIndexOf('.') + 1).toLowerCase()
  if (!IMAGE_EXT.has(ext)) {
    sc.warnings.add(`Some pictures are in a format the app cannot show (${ext.toUpperCase()}) and were left out.`)
    return null
  }
  const bytes = sc.pkg.bytes(target)
  if (!bytes) return null
  return sc.store(target.slice(target.lastIndexOf('/') + 1), bytes)
}

function readPicture(sc: ShapeContext, part: Part, pic: XmlElement, box: Box): ImageElement | null {
  const nvPr = child(child(pic, 'nvPicPr'), 'nvPr')
  if (child(nvPr, 'videoFile') || child(nvPr, 'audioFile')) sc.warnings.add('Videos and sounds inside the presentation come in as still pictures.')
  const file = storeImage(sc, part, child(child(pic, 'blipFill'), 'blip')?.attrs.embed)
  if (!file) return null
  return {
    id: globalThis.crypto.randomUUID(),
    kind: 'image',
    file,
    x: Math.round(box.x),
    y: Math.round(box.y),
    w: Math.max(4, Math.round(box.w)),
    h: Math.max(4, Math.round(box.h)),
    rotation: box.rot,
    opacity: 1,
    fit: 'fill',
    radius: 0
  }
}

/** Walk a shape tree, turning shapes into elements. Placeholders are skipped on layouts and masters. */
function readTree(sc: ShapeContext, part: Part, tree: XmlElement | undefined, out: SlideElement[], skipPlaceholders: boolean): void {
  for (const node of tree?.children ?? []) {
    if (node.type !== 'element') continue
    let shape = node
    if (node.name === 'AlternateContent') {
      // Newer shape kinds come with a plain fallback.
      const fallback = child(node, 'Fallback') ?? child(node, 'Choice')
      if (fallback) readTree(sc, part, fallback, out, skipPlaceholders)
      continue
    }
    if (shape.name === 'sp' || shape.name === 'pic') {
      const ph = placeholderOf(shape)
      if (ph && skipPlaceholders) continue
      // Footers, slide numbers and dates are usually empty fields; leave them out.
      if (ph && ['dt', 'ftr', 'sldNum'].includes(ph.type)) continue
      const chain = shape.name === 'sp' ? inheritedPlaceholders(sc, part, shape) : []
      const raw = readXfrm(shape) ?? chain.map((p) => readXfrm(p.sp)).find((b) => !!b) ?? null
      if (!raw) continue
      const box = sc.transform(raw)
      const element = shape.name === 'pic' ? readPicture(sc, part, shape, box) : readText(sc, part, shape, box, chain)
      if (element) out.push(element)
      // A picture fill inside a shape.
      if (shape.name === 'sp') {
        const blip = child(child(child(shape, 'spPr'), 'blipFill'), 'blip')
        const file = blip ? storeImage(sc, part, blip.attrs.embed) : null
        if (file) {
          out.splice(out.length - (element ? 1 : 0), 0, {
            id: globalThis.crypto.randomUUID(),
            kind: 'image',
            file,
            x: Math.round(box.x),
            y: Math.round(box.y),
            w: Math.round(box.w),
            h: Math.round(box.h),
            rotation: box.rot,
            opacity: 1,
            fit: 'cover',
            radius: 0
          })
        }
      }
    } else if (shape.name === 'grpSp') {
      const props = child(shape, 'grpSpPr')
      const xfrm = child(props, 'xfrm')
      const off = child(xfrm, 'off')
      const ext = child(xfrm, 'ext')
      const chOff = child(xfrm, 'chOff')
      const chExt = child(xfrm, 'chExt')
      const outer = sc.transform
      let inner: Transform = outer
      if (off && ext && chOff && chExt) {
        const sx = num(chExt.attrs.cx) ? num(ext.attrs.cx) / num(chExt.attrs.cx) : 1
        const sy = num(chExt.attrs.cy) ? num(ext.attrs.cy) / num(chExt.attrs.cy) : 1
        inner = (b) =>
          outer({
            x: num(off.attrs.x) + (b.x - num(chOff.attrs.x)) * sx,
            y: num(off.attrs.y) + (b.y - num(chOff.attrs.y)) * sy,
            w: b.w * sx,
            h: b.h * sy,
            rot: b.rot
          })
      }
      readTree({ ...sc, transform: inner }, part, shape, out, skipPlaceholders)
    } else if (shape.name === 'graphicFrame') {
      sc.warnings.add('Tables, charts and SmartArt are left out. Copy their text into a text box if you need it.')
    }
  }
}

function readBackground(sc: ShapeContext, parts: (Part | null)[]): SongBackground | null {
  for (const part of parts) {
    if (!part) continue
    const root = part.xml.children.find((c): c is XmlElement => c.type === 'element')
    const bg = child(child(root, 'cSld'), 'bg')
    if (!bg) continue
    const bgPr = child(bg, 'bgPr')
    const bgRef = child(bg, 'bgRef')
    if (bgPr) {
      const solid = readColour(child(bgPr, 'solidFill'), sc.ctx)
      if (solid) return { kind: 'colour', colour: solid.hex }
      const grad = child(bgPr, 'gradFill')
      if (grad) {
        const stops = children(child(grad, 'gsLst'), 'gs')
        const from = readColour(stops[0], sc.ctx)
        const to = readColour(stops[stops.length - 1], sc.ctx)
        if (from && to) return { kind: 'gradient', from: from.hex, to: to.hex }
      }
      const blip = child(child(bgPr, 'blipFill'), 'blip')
      if (blip) {
        const file = storeImage(sc, part, blip.attrs.embed)
        if (file) return { kind: 'image', file, dim: 0 }
      }
    }
    if (bgRef) {
      const c = readColour(bgRef, sc.ctx)
      if (c) return { kind: 'colour', colour: c.hex }
    }
  }
  // PowerPoint's default is a white slide.
  return { kind: 'colour', colour: sc.theme.colours.get(sc.ctx.map.bg1 ?? 'lt1') ?? '#ffffff' }
}

export function readPptx(bytes: Uint8Array, store: StoreImage): PptxResult {
  const pkg = new Package(bytes)
  const presentation = pkg.part('ppt/presentation.xml')
  if (!presentation) throw new Error('This file is not a PowerPoint presentation (.pptx).')
  const pres = child(presentation.xml, 'presentation')
  const size = child(pres, 'sldSz')
  const cx = num(size?.attrs.cx, 12192000) || 12192000
  const cy = num(size?.attrs.cy, 6858000) || 6858000
  // Fit the slide inside the 16:9 canvas, centred: a 4:3 slide gets bars at the sides.
  const scale = Math.min(CANVAS_W / cx, CANVAS_H / cy)
  const offX = (CANVAS_W - cx * scale) / 2
  const offY = (CANVAS_H - cy * scale) / 2
  const transform: Transform = (b) => ({ x: offX + b.x * scale, y: offY + b.y * scale, w: b.w * scale, h: b.h * scale, rot: b.rot })

  const warnings = new Set<string>()
  if (Math.abs(cx / cy - 16 / 9) > 0.02) warnings.add('The slides are not widescreen (16:9), so they have bars at the sides.')
  const slides: DeckSlide[] = []
  let hidden = 0
  for (const id of children(child(pres, 'sldIdLst'), 'sldId')) {
    const path = presentation.rels.get(id.attrs.id ?? '')
    const part = path ? pkg.part(path) : null
    if (!part) continue
    const sld = child(part.xml, 'sld')
    if (sld?.attrs.show === '0') {
      hidden++
      continue
    }
    const layout = pkg.related(part, 'slideLayout')
    const master = layout ? pkg.related(layout, 'slideMaster') : null
    const theme = readTheme(pkg, master)
    const clrMap = child(child(master?.xml, 'sldMaster'), 'clrMap')?.attrs ?? {}
    const override = child(child(sld, 'clrMapOvr'), 'overrideClrMapping')?.attrs
    const map = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2', ...clrMap, ...(override ?? {}) }
    const sc: ShapeContext = { pkg, ctx: { theme, map }, theme, master, transform, scale, store, warnings }

    const elements: SlideElement[] = []
    // Pictures and shapes on the master and layout (logos, bands) show on the slide too, unless it hides them.
    const showMaster = (part: Part | null): boolean => {
      const root = part?.xml.children.find((c): c is XmlElement => c.type === 'element')
      return root?.attrs.showMasterSp !== '0'
    }
    if (showMaster(part) && showMaster(layout)) {
      readTree(sc, master!, child(child(child(master?.xml, 'sldMaster'), 'cSld'), 'spTree'), elements, true)
    }
    if (layout && showMaster(part)) readTree(sc, layout, child(child(child(layout.xml, 'sldLayout'), 'cSld'), 'spTree'), elements, true)
    readTree(sc, part, child(child(sld, 'cSld'), 'spTree'), elements, false)

    slides.push(newDeckSlide({ background: readBackground(sc, [part, layout, master]), elements: elements.slice(0, 80) }))
  }
  if (hidden) warnings.add(`${hidden} hidden ${hidden === 1 ? 'slide was' : 'slides were'} left out.`)
  if (slides.length === 0) throw new Error('This presentation has no slides.')
  return { slides, warnings: [...warnings] }
}
