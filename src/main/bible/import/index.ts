import { basename, extname } from 'node:path'
import { unzipSync } from 'fflate'
import { bookOrder } from '@shared/bible/books'
import { abbreviate, decodeText, guessLanguage, rootElement, type ParsedBible } from './common'
import { parseUsfm } from './usfm'
import { parseOpenSong, parseOsis, parseZefania } from './xml-formats'

export type { ParsedBible } from './common'

export interface InputFile {
  name: string
  bytes: Uint8Array
}

const usfmExtensions = new Set(['.usfm', '.sfm', '.ptx', '.usx-sfm'])

function isUsfm(file: InputFile, text: string): boolean {
  return usfmExtensions.has(extname(file.name).toLowerCase()) || /^﻿?\s*\\id\s+[A-Z0-9]{3}/.test(text)
}

/** Unpacks zip files (eBible.org ships USFM as a zip) and drops folders and macOS clutter. */
function expand(files: InputFile[]): InputFile[] {
  const out: InputFile[] = []
  for (const file of files) {
    if (extname(file.name).toLowerCase() !== '.zip') {
      out.push(file)
      continue
    }
    const entries = unzipSync(file.bytes)
    for (const [name, bytes] of Object.entries(entries)) {
      if (name.endsWith('/') || name.includes('__MACOSX') || basename(name).startsWith('.')) continue
      const ext = extname(name).toLowerCase()
      if (usfmExtensions.has(ext) || ext === '.xml' || ext === '.osis' || ext === '.txt') out.push({ name, bytes })
    }
  }
  return out
}

function parseXml(text: string): ParsedBible {
  const root = rootElement(text)
  if (root === 'xmlbible') return parseZefania(text)
  if (root === 'osis' || root === 'osistext') return parseOsis(text)
  if (root === 'bible') return parseOpenSong(text)
  throw new Error(
    root
      ? `This XML file is not a Bible format the app reads (its root is <${root}>). Use Zefania XML, OSIS, OpenSong or USFM.`
      : 'This file does not look like XML or USFM.'
  )
}

/**
 * Reads one Bible from the chosen files: a Zefania, OSIS or OpenSong XML file,
 * one or more USFM files, or a zip of either. Throws with a readable message.
 */
export function parseBibleFiles(input: InputFile[]): ParsedBible {
  const files = expand(input)
  if (files.length === 0) throw new Error('No Bible files found. Choose a .xml, .usfm, .sfm or .zip file.')

  const decoded = files.map((f) => ({ file: f, text: decodeText(f.bytes) }))
  const usfm = decoded.filter(({ file, text }) => isUsfm(file, text))
  let bible: ParsedBible
  if (usfm.length > 0) {
    bible = parseUsfm(usfm.map(({ file, text }) => ({ name: file.name, text })))
  } else {
    const xml = decoded.filter(({ text }) => /^﻿?\s*</.test(text))
    if (xml.length === 0) throw new Error('This file does not look like XML or USFM.')
    if (xml.length > 1) throw new Error('Choose one XML Bible at a time.')
    bible = parseXml(xml[0].text)
  }

  bible.books = bible.books.filter((b) => b.verses.length > 0).sort((a, b) => bookOrder(a.osis) - bookOrder(b.osis))
  if (bible.books.length === 0) throw new Error('No verses were found in this file.')

  const stem = basename(input[0].name, extname(input[0].name))
  if (!bible.name.trim()) bible.name = stem
  bible.name = bible.name.trim()
  if (!bible.abbrev.trim()) bible.abbrev = abbreviate(bible.name)
  bible.abbrev = bible.abbrev.trim().slice(0, 12)
  if (!bible.language) bible.language = guessLanguage(bible.books)
  return bible
}
