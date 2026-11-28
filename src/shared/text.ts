/** Text helpers for songs in Hungarian, Romanian and English. */

/** Accent-insensitive form for search, so "aldott" finds "Áldott" and "lumina" finds "Lumină". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/**
 * Decode a file's bytes. UTF-8 and UTF-16 (with a byte order mark) are detected;
 * anything that is not valid UTF-8 is read as Windows-1250, the Central European
 * code page older Hungarian and Romanian song files were saved in.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3))
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1250').decode(bytes)
  }
}

const HU_WORDS = new Set(['és', 'a', 'az', 'hogy', 'nem', 'uram', 'jézus', 'te', 'én', 'is', 'mint', 'szív', 'szívem', 'isten', 'neked', 'ő', 'van', 'egy', 'meg', 'ki'])
const RO_WORDS = new Set(['și', 'si', 'să', 'sa', 'de', 'în', 'in', 'cu', 'pe', 'isus', 'doamne', 'eu', 'tu', 'mă', 'ma', 'ce', 'la', 'un', 'o', 'dumnezeu', 'mea', 'meu', 'ta'])
const EN_WORDS = new Set(['the', 'and', 'you', 'lord', 'is', 'my', 'i', 'of', 'to', 'your', 'in', 'we', 'will', 'he', 'god', 'jesus', 'love', 'be', 'that', 'me', 'how', 'for', 'his', 'all', 'our', 'with', 'are', 'this', 'from', 'king', 'praise', 'like'])

/** Best guess at the language of a lyric: "hu", "ro" or "en". Empty when there is too little text. */
export function detectLanguage(text: string): string {
  const lower = text.toLowerCase()
  const ro = (lower.match(/[ăâîșşțţ]/g) ?? []).length
  const hu = (lower.match(/[őűöüéáíóúõû]/g) ?? []).length
  if (ro > 2 && ro > hu / 3) return 'ro'
  if (hu > 2 && hu > ro * 3) return 'hu'
  const score = { hu: 0, ro: 0, en: 0 }
  for (const word of lower.split(/[^\p{L}]+/u)) {
    if (HU_WORDS.has(word)) score.hu++
    if (RO_WORDS.has(word)) score.ro++
    if (EN_WORDS.has(word)) score.en++
  }
  const best = (Object.keys(score) as (keyof typeof score)[]).sort((a, b) => score[b] - score[a])[0]
  return score[best] > 1 ? best : ''
}

/**
 * Tidy imported text: Unicode NFC, Romanian comma-below letters instead of the
 * old cedilla ones, and Hungarian ő/ű instead of the õ/û that Latin-1 files use.
 */
export function normalizeLyrics(text: string, language: string): string {
  let out = text.normalize('NFC').replace(/ /g, ' ')
  if (language === 'ro') out = out.replace(/ş/g, 'ș').replace(/Ş/g, 'Ș').replace(/ţ/g, 'ț').replace(/Ţ/g, 'Ț')
  if (language === 'hu') out = out.replace(/õ/g, 'ő').replace(/Õ/g, 'Ő').replace(/û/g, 'ű').replace(/Û/g, 'Ű')
  return out
}

export const LANGUAGES: { code: string; name: string }[] = [
  { code: 'hu', name: 'Hungarian' },
  { code: 'ro', name: 'Romanian' },
  { code: 'en', name: 'English' },
  { code: 'de', name: 'German' },
  { code: '', name: 'Other' }
]
