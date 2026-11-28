import { defaultLook, type Look, type SongBackground } from './types'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const colour = (v: unknown): string | null => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null)
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v : '').slice(0, max)

/** A media file name as the media folder stores it: letters, digits, dots and dashes only. */
export const isMediaFile = (v: unknown): v is string => typeof v === 'string' && /^[\w-]+\.[a-z0-9]+$/i.test(v) && v.length < 120

/** Only well-formed backgrounds reach the slide CSS. Anything else becomes null. */
export function cleanBackground(input: unknown): SongBackground | null {
  if (!isObject(input)) return null
  if (input.kind === 'colour' && colour(input.colour)) return { kind: 'colour', colour: colour(input.colour)! }
  if (input.kind === 'gradient' && colour(input.from) && colour(input.to)) {
    return { kind: 'gradient', from: colour(input.from)!, to: colour(input.to)! }
  }
  if ((input.kind === 'image' || input.kind === 'video') && isMediaFile(input.file)) {
    const dim = typeof input.dim === 'number' && Number.isFinite(input.dim) ? Math.min(0.85, Math.max(0, input.dim)) : 0.35
    return { kind: input.kind, file: input.file, dim }
  }
  return null
}

/** Same key means the same picture on screen, so a fade only runs when the background really changes. */
export function backgroundKey(bg: SongBackground | null | undefined): string {
  if (!bg) return 'theme'
  switch (bg.kind) {
    case 'colour':
      return `c:${bg.colour}`
    case 'gradient':
      return `g:${bg.from}:${bg.to}`
    case 'image':
    case 'video':
      // The dim is drawn as its own veil, so changing it does not restart a video.
      return `${bg.kind}:${bg.file}`
  }
}

const ms = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(5000, Math.max(0, v))) : fallback

/** Checks a look from the settings or from the operator, filling gaps with the defaults. */
export function cleanLook(input: unknown): Look {
  const l = isObject(input) ? input : {}
  const logo = isObject(l.logo) ? l.logo : {}
  const presets = Array.isArray(l.stagePresets)
    ? l.stagePresets.map((p) => str(p, 80).trim()).filter(Boolean).slice(0, 12)
    : defaultLook.stagePresets
  return {
    logo: {
      text: typeof logo.text === 'string' ? str(logo.text, 120) : defaultLook.logo.text,
      subtitle: str(logo.subtitle, 200),
      image: isMediaFile(logo.image) ? logo.image : null,
      background: cleanBackground(logo.background)
    },
    textFadeMs: ms(l.textFadeMs, defaultLook.textFadeMs),
    backgroundFadeMs: ms(l.backgroundFadeMs, defaultLook.backgroundFadeMs),
    scriptureReference: l.scriptureReference === 'top' ? 'top' : l.scriptureReference === 'bottom' ? 'bottom' : defaultLook.scriptureReference,
    stagePresets: presets
  }
}

/** "4:05", or "1:02:05" past an hour. Negative values get a minus. */
export function formatDuration(msValue: number): string {
  const negative = msValue < 0
  const total = Math.floor(Math.abs(msValue) / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  const body = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
  return negative ? `−${body}` : body
}

/**
 * The next time the clock shows hh:mm, as Date.now() ms: today if still ahead, otherwise tomorrow.
 * Returns null for a malformed time.
 */
export function nextClockTime(hhmm: string, from = new Date()): number | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(hhmm.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), h, min, 0, 0)
  if (d.getTime() <= from.getTime()) d.setDate(d.getDate() + 1)
  return d.getTime()
}
