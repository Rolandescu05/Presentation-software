import { stripChords } from '../chordpro'
import { detectLanguage, normalizeLyrics } from '../text'
import { defaultSongStyle, type Song } from '../types'
import type { ParsedSong } from './build'
import { parseChordPro } from './chordpro'
import { isOpenLyrics, parseOpenLyrics } from './openlyrics'
import { isOpenSong, parseOpenSong } from './opensong'
import { parsePlainText } from './plaintext'
import { isProPresenter6, parseProPresenter6 } from './propresenter'
import { isSongBeamer, parseSongBeamer } from './songbeamer'
import { isSongSelectUsr, parseSongSelectUsr } from './songselect'

export type { ParsedSection, ParsedSong } from './build'
export { toChordPro } from './chordpro'
export { toOpenLyrics } from './openlyrics'

/** File types the import dialog offers. */
export const IMPORT_EXTENSIONS = ['txt', 'cho', 'chordpro', 'chopro', 'crd', 'chord', 'pro', 'xml', 'usr', 'pro6', 'sng']

export const IMPORT_FORMATS = [
  { name: 'Plain text', detail: 'Lyrics pasted or saved as .txt, with or without chords above the lines' },
  { name: 'ChordPro', detail: '.cho, .chordpro, .chopro, .crd' },
  { name: 'OpenLyrics', detail: '.xml from OpenLP, Quelea, FreeWorship and others' },
  { name: 'OpenSong', detail: 'song files from OpenSong (often with no extension)' },
  { name: 'ProPresenter 6', detail: '.pro6' },
  { name: 'SongSelect', detail: '.usr and .txt downloads from CCLI SongSelect' },
  { name: 'SongBeamer', detail: '.sng' }
]

function baseName(fileName: string): string {
  const name = fileName.split(/[\\/]/).pop() ?? fileName
  return name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()
}

export class ImportError extends Error {}

/** Read one song file, guessing the format from its content and name. */
export function parseSongFile(fileName: string, text: string): ParsedSong {
  const ext = /\.([^.\\/]+)$/.exec(fileName)?.[1]?.toLowerCase() ?? ''
  if (text.includes('\u0000')) {
    throw new ImportError(
      ext === 'pro'
        ? 'This looks like a ProPresenter 7 file, which cannot be read. In ProPresenter, export the song as text or ChordPro and import that.'
        : 'This is not a text file.'
    )
  }
  const body = text.replace(/^﻿/, '')
  let song: ParsedSong
  if (isOpenLyrics(body)) song = parseOpenLyrics(body)
  else if (isProPresenter6(body)) song = parseProPresenter6(body)
  else if (isOpenSong(body)) song = parseOpenSong(body)
  else if (isSongSelectUsr(body)) song = parseSongSelectUsr(body)
  else if (isSongBeamer(body)) song = parseSongBeamer(body)
  else if (['cho', 'chordpro', 'chopro', 'crd', 'chord', 'pro'].includes(ext) || /^\s*\{\s*(title|t)\s*:/im.test(body)) song = parseChordPro(body)
  else if (/^\s*</.test(body)) throw new ImportError('This XML file is not a song format the app knows.')
  else song = parsePlainText(body, baseName(fileName))
  return finish(song, baseName(fileName))
}

/** Lyrics typed or pasted into the import dialog. */
export function parsePastedText(text: string): ParsedSong {
  const body = text.trim()
  const song = /^\s*\{\s*(title|t)\s*:/im.test(body) ? parseChordPro(body) : parsePlainText(body)
  return finish(song, '')
}

function finish(song: ParsedSong, fallbackTitle: string): ParsedSong {
  if (!song.title || song.title === 'Untitled song') song.title = fallbackTitle || song.title || 'Untitled song'
  const lyrics = song.sections.map((s) => s.body).join('\n')
  if (!song.language) song.language = detectLanguage(stripChords(lyrics) + ' ' + song.title)
  song.title = normalizeLyrics(song.title, song.language).trim()
  song.authors = normalizeLyrics(song.authors, song.language).trim()
  for (const section of song.sections) section.body = normalizeLyrics(section.body, song.language)
  if (song.sections.length === 0) song.warnings.push('No lyrics were found in this file.')
  return song
}

/** A parsed song as a library song with fresh ids, ready to save. */
export function parsedToSong(parsed: ParsedSong, folderId: string | null, newId: () => string): Song {
  const ids = parsed.sections.map(() => newId())
  const order = parsed.order.map((i) => ids[i]).filter(Boolean)
  const arrangementId = newId()
  return {
    id: newId(),
    folderId,
    title: parsed.title,
    authors: parsed.authors,
    copyright: parsed.copyright,
    ccliNumber: parsed.ccliNumber,
    defaultKey: parsed.defaultKey,
    language: parsed.language,
    tempo: parsed.tempo,
    tags: parsed.tags,
    style: { ...defaultSongStyle },
    sections: parsed.sections.map((s, i) => ({ id: ids[i], type: s.type, number: s.number, label: s.label, body: s.body })),
    arrangement: order,
    arrangements: [{ id: arrangementId, name: 'Default', order }]
  }
}
