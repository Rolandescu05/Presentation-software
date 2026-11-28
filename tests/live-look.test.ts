import { describe, expect, it } from 'vitest'
import { buildScriptureSlides, splitVerseText } from '@shared/bible/slides'
import { backgroundKey, cleanBackground, cleanLook, formatDuration, nextClockTime } from '@shared/look'
import { cleanItem } from '@shared/service'
import { defaultLook, timerElapsed } from '@shared/types'
import { parseRange } from '../src/main/media-range'

describe('backgrounds', () => {
  it('keeps well-formed backgrounds, videos included', () => {
    expect(cleanBackground({ kind: 'video', file: 'abc123.mp4', dim: 0.3 })).toEqual({ kind: 'video', file: 'abc123.mp4', dim: 0.3 })
    expect(cleanBackground({ kind: 'image', file: 'a.jpg', dim: 9 })).toEqual({ kind: 'image', file: 'a.jpg', dim: 0.85 })
    expect(cleanBackground({ kind: 'colour', colour: '#000' })).toEqual({ kind: 'colour', colour: '#000' })
  })

  it('drops anything that could escape the media folder or the CSS', () => {
    expect(cleanBackground({ kind: 'video', file: '../secret.mp4', dim: 0 })).toBeNull()
    expect(cleanBackground({ kind: 'image', file: 'a.jpg") url(evil', dim: 0 })).toBeNull()
    expect(cleanBackground({ kind: 'colour', colour: 'red; background: url(x)' })).toBeNull()
    expect(cleanBackground('nonsense')).toBeNull()
  })

  it('gives the same key for the same picture, so changing the darkness does not restart a fade', () => {
    expect(backgroundKey({ kind: 'video', file: 'a.mp4', dim: 0.2 })).toBe(backgroundKey({ kind: 'video', file: 'a.mp4', dim: 0.5 }))
    expect(backgroundKey(null)).not.toBe(backgroundKey({ kind: 'colour', colour: '#000' }))
  })
})

describe('look', () => {
  it('fills gaps with the defaults and clamps fades', () => {
    expect(cleanLook(null)).toEqual(defaultLook)
    const look = cleanLook({ textFadeMs: -5, backgroundFadeMs: 99999, scriptureReference: 'top', logo: { text: 'Gyülekezet', image: '../x.png' } })
    expect(look.textFadeMs).toBe(0)
    expect(look.backgroundFadeMs).toBe(5000)
    expect(look.scriptureReference).toBe('top')
    expect(look.logo).toEqual({ text: 'Gyülekezet', subtitle: '', image: null, background: null })
  })

  it('keeps stage presets tidy', () => {
    expect(cleanLook({ stagePresets: ['  Refrén ', '', 'Még egyszer'] }).stagePresets).toEqual(['Refrén', 'Még egyszer'])
  })
})

describe('timers', () => {
  it('formats durations', () => {
    expect(formatDuration(65_000)).toBe('1:05')
    expect(formatDuration(3_725_000)).toBe('1:02:05')
    expect(formatDuration(-30_000)).toBe('−0:30')
  })

  it('counts a paused and a running stage timer', () => {
    expect(timerElapsed({ runningSince: null, elapsedMs: 5000, limitMs: null }, 99_999)).toBe(5000)
    expect(timerElapsed({ runningSince: 10_000, elapsedMs: 5000, limitMs: null }, 12_000)).toBe(7000)
  })

  it('finds the next time the clock shows hh:mm', () => {
    const now = new Date(2026, 10, 29, 9, 30)
    expect(nextClockTime('10:00', now)).toBe(new Date(2026, 10, 29, 10, 0).getTime())
    expect(nextClockTime('9:00', now)).toBe(new Date(2026, 10, 30, 9, 0).getTime())
    expect(nextClockTime('25:00', now)).toBeNull()
    expect(nextClockTime('soon', now)).toBeNull()
  })
})

describe('media byte ranges', () => {
  it('reads the ranges videos ask for', () => {
    expect(parseRange(null, 1000)).toBeNull()
    expect(parseRange('bytes=0-', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRange('bytes=100-199', 1000)).toEqual({ start: 100, end: 199 })
    expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 })
  })

  it('refuses ranges outside the file', () => {
    expect(parseRange('bytes=1000-', 1000)).toBe('invalid')
    expect(parseRange('bytes=500-100', 1000)).toBe('invalid')
  })
})

describe('long verses', () => {
  const long =
    'Ekkor hívták a király íróit a harmadik hónapban, vagyis Sziván hónapban, annak huszonharmadik napján. Megírták mindazt, amit Márdokeus parancsolt a zsidóknak, a satrapáknak, a helytartóknak és a tartományok vezetőinek Indiától Etiópiáig, százhuszonhét tartománynak, minden tartománynak a maga írásával, minden népnek a maga nyelvén, a zsidóknak is a maguk írásával és nyelvén.'

  it('splits at punctuation into parts of about equal length', () => {
    const parts = splitVerseText(long, 2)
    expect(parts).toHaveLength(2)
    expect(parts[0]).toMatch(/[.,;:]$/)
    expect(Math.abs(parts[0].length - parts[1].length)).toBeLessThan(long.length * 0.3)
    expect(parts.join(' ')).toBe(long)
  })

  it('prefers the end of a sentence near the middle over a comma', () => {
    const text = 'Az első mondat itt van, egészen hosszan írva. A második mondat, szintén hosszan írva itt.'
    expect(splitVerseText(text, 2)[0]).toBe('Az első mondat itt van, egészen hosszan írva.')
  })

  it('puts a verse too long for one slide on several, in every translation alike', () => {
    const short = { book: 'Esth', chapter: 8, verse: 8, text: 'Rövid vers.' }
    const verse = { book: 'Esth', chapter: 8, verse: 9, text: long }
    const ro = { ...verse, text: long.toUpperCase() }
    const slides = buildScriptureSlides(
      'Esth',
      [
        { abbrev: 'KÁR', language: 'hu', bookName: 'Eszter', verses: [short, verse] },
        { abbrev: 'COR', language: 'ro', bookName: 'Estera', verses: [{ ...short }, ro] }
      ],
      { layout: 'columns', versesPerSlide: 0 }
    )
    // The short verse on its own, then the long one in parts.
    expect(slides.length).toBeGreaterThanOrEqual(3)
    const parts = slides.slice(1)
    expect(parts.every((s) => s.scripture?.columns.every((c) => c.verses[0].part?.count === parts.length))).toBe(true)
    expect(parts[0].label).toContain('(1/')
    expect(parts.map((s) => s.scripture!.columns[0].verses[0].text).join(' ')).toBe(long)
    expect(parts.map((s) => s.scripture!.columns[1].verses[0].text).join(' ')).toBe(long.toUpperCase())
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length)
  })

  it('keeps the part when a service is saved and opened again', () => {
    const slide = {
      id: 'x',
      sectionType: null,
      label: '8,9 (1/2)',
      lines: ['a'],
      footer: '',
      scripture: { layout: 'columns', columns: [{ abbrev: 'K', language: 'hu', reference: 'Eszter 8,9', verses: [{ chapter: 8, verse: 9, text: 'a', part: { index: 0, count: 2 } }] }] }
    }
    const item = cleanItem({ kind: 'scripture', id: 'i', title: 'Eszter', slides: [slide] })
    expect(item?.kind === 'scripture' && item.slides[0].scripture?.columns[0].verses[0].part).toEqual({ index: 0, count: 2 })
  })
})
