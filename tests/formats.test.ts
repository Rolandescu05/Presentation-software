import { describe, expect, it } from 'vitest'
import { parsedToSong, parsePastedText, parseSongFile, toChordPro, toOpenLyrics } from '@shared/formats'
import { parseHeader } from '@shared/formats/headers'
import { rtfToText } from '@shared/formats/propresenter'
import { sectionsToText, textToSections } from '@shared/songtext'
import { decodeText, detectLanguage } from '@shared/text'

let n = 0
const id = (): string => `id${++n}`
const labels = (song: ReturnType<typeof parseSongFile>): string[] =>
  song.order.map((i) => `${song.sections[i].type}${song.sections[i].number ?? ''}`)

describe('section headings', () => {
  it('knows English, Hungarian and Romanian names', () => {
    expect(parseHeader('Verse 1')).toMatchObject({ type: 'verse', number: 1 })
    expect(parseHeader('[Chorus]')).toMatchObject({ type: 'chorus', number: null })
    expect(parseHeader('Refren:')).toMatchObject({ type: 'chorus' })
    expect(parseHeader('Strofa 2')).toMatchObject({ type: 'verse', number: 2 })
    expect(parseHeader('2. versszak')).toMatchObject({ type: 'verse', number: 2 })
    expect(parseHeader('Refrén')).toMatchObject({ type: 'chorus' })
    expect(parseHeader('Híd')).toMatchObject({ type: 'bridge' })
    expect(parseHeader('Chorus x2')).toMatchObject({ type: 'chorus', repeat: 2 })
    expect(parseHeader('V1:')).toMatchObject({ type: 'verse', number: 1 })
  })

  it('does not mistake lyrics or chords for headings', () => {
    expect(parseHeader('Amazing grace')).toBeNull()
    expect(parseHeader('[C]')).toBeNull()
    expect(parseHeader('B')).toBeNull()
    expect(parseHeader('Hallelujah')).toBeNull()
  })
})

describe('plain text', () => {
  it('reads a pasted song with headings, a title and chords above the words', () => {
    const song = parsePastedText(`Lumină în zori

Strofa 1
C               F
Lumină în zori, cântec nou,
C                 G
Inima mea Îți dă ecou.

Refren
F        C
Sfânt, sfânt ești Tu,
G
Îndurarea Ta nu piere.

Strofa 2
Când drumul e greu și-ntunecat,
Țin minte cât m-ai iubit și iertat.

Refren`)
    expect(song.title).toBe('Lumină în zori')
    expect(song.language).toBe('ro')
    expect(labels(song)).toEqual(['verse1', 'chorus', 'verse2', 'chorus'])
    expect(song.sections[0].body.split('\n')[0]).toBe('[C]Lumină în zori, [F]cântec nou,')
    expect(song.sections[1].body.split('\n')[1]).toBe('[G]Îndurarea Ta nu piere.')
  })

  it('guesses sections when there are no headings', () => {
    const song = parsePastedText(`Első versszak sora
Még egy sor itt van

Ez a refrén, áldott légy
Ez a refrén vége

Második versszak, ő és ű
Második vége

Ez a refrén, áldott légy
Ez a refrén vége`)
    expect(song.language).toBe('hu')
    expect(labels(song)).toEqual(['verse1', 'chorus', 'verse2', 'chorus'])
    expect(song.warnings.length).toBe(1)
  })

  it('reads SongSelect text downloads', () => {
    const song = parseSongFile(
      'x.txt',
      `Amazing Grace

Verse 1
Amazing grace how sweet the sound
That saved a wretch like me

Verse 2
'Twas grace that taught my heart to fear

CCLI Song # 22025
John Newton
Public Domain
For use solely with the SongSelect® Terms of Use.  All rights reserved. www.ccli.com
CCLI License # 12345`
    )
    expect(song.title).toBe('Amazing Grace')
    expect(song.ccliNumber).toBe('22025')
    expect(song.authors).toBe('John Newton')
    expect(song.sections).toHaveLength(2)
  })

  it('fixes old Romanian and Hungarian letters', () => {
    const ro = parsePastedText('Titlu\n\nŞi îndurarea Ta, Doamne, ţine-mă\nPe calea Ta să merg mereu, şi eu')
    expect(ro.sections[0].body).toContain('Și')
    expect(ro.sections[0].body).toContain('ține')
    const hu = parsePastedText('Cím\n\nSzívem örökké dicsõít, Uram\nHûséged nagy, õ és ű')
    expect(hu.sections[0].body).toContain('dicsőít')
    expect(hu.sections[0].body).toContain('Hűséged')
  })
})

describe('ChordPro', () => {
  const file = `{title: Csendes reggel}
{artist: Demo}
{key: D}
{tempo: 72}
# a comment

{start_of_verse: Verse 1}
[D]Csendes reggel, [G]fény ragyog,
[D]Hálát adva [A]itt vagyok.
{end_of_verse}

{soc}
[G]Áldott légy, [D]Uram, örökké,
{eoc}

{c: Verse 2}
[D]Hosszú úton, [G]völgyön át

{chorus}
`
  it('reads metadata, sections, comments as headings and chorus repeats', () => {
    const song = parseSongFile('song.cho', file)
    expect(song.format).toBe('ChordPro')
    expect(song).toMatchObject({ title: 'Csendes reggel', authors: 'Demo', defaultKey: 'D', tempo: 72, language: 'hu' })
    expect(labels(song)).toEqual(['verse1', 'chorus', 'verse2', 'chorus'])
    expect(song.sections[1].body).toBe('[G]Áldott légy, [D]Uram, örökké,')
  })

  it('writes ChordPro that reads back the same', () => {
    const song = parsedToSong(parseSongFile('song.cho', file), null, id)
    const again = parseSongFile('again.cho', toChordPro(song))
    expect(labels(again)).toEqual(['verse1', 'chorus', 'verse2', 'chorus'])
    expect(again.sections.map((s) => s.body)).toEqual(song.sections.map((s) => s.body))
  })
})

describe('OpenLyrics', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8" createdIn="OpenLP 2.4">
  <properties>
    <titles><title>Amazing Grace</title></titles>
    <authors><author>John Newton</author></authors>
    <copyright>Public domain</copyright>
    <ccliNo>22025</ccliNo>
    <verseOrder>v1 c v2 c</verseOrder>
  </properties>
  <lyrics>
    <verse name="v1" lang="en">
      <lines>A<chord name="G"/>mazing grace, how <chord name="C"/>sweet the sound<br/>That saved a wretch like me</lines>
    </verse>
    <verse name="c" lang="en"><lines>Praise &amp; glory<br/>Forever</lines></verse>
    <verse name="v2" lang="en"><lines>'Twas grace</lines><lines>Second slide</lines></verse>
  </lyrics>
</song>`

  it('reads titles, chords, entities, slides and the verse order', () => {
    const song = parseSongFile('amazing.xml', xml)
    expect(song.format).toBe('OpenLyrics')
    expect(song).toMatchObject({ title: 'Amazing Grace', authors: 'John Newton', ccliNumber: '22025', language: 'en' })
    expect(labels(song)).toEqual(['verse1', 'chorus', 'verse2', 'chorus'])
    expect(song.sections[0].body).toBe('A[G]mazing grace, how [C]sweet the sound\nThat saved a wretch like me')
    expect(song.sections[1].body).toBe('Praise & glory\nForever')
    expect(song.sections[2].body).toBe("'Twas grace\n\nSecond slide")
  })

  it('writes OpenLyrics that reads back the same', () => {
    const song = parsedToSong(parseSongFile('amazing.xml', xml), null, id)
    const again = parseSongFile('again.xml', toOpenLyrics(song, 'Test'))
    expect(labels(again)).toEqual(labels(parseSongFile('amazing.xml', xml)))
    expect(again.sections.map((s) => s.body)).toEqual(song.sections.map((s) => s.body))
  })
})

describe('other apps', () => {
  it('reads OpenSong files with chord lines and a presentation order', () => {
    const song = parseSongFile(
      'Amazing Grace',
      `<?xml version="1.0" encoding="UTF-8"?>
<song>
  <title>Amazing Grace</title>
  <author>John Newton</author>
  <presentation>V1 C V2</presentation>
  <lyrics>[V]
.G          C
1Amazing grace how sweet
2'Twas grace that taught
[C]
 Praise him||Praise him again
</lyrics>
</song>`
    )
    expect(song.format).toBe('OpenSong')
    expect(labels(song)).toEqual(['verse1', 'chorus', 'verse2'])
    expect(song.sections[0].body).toBe('[G]Amazing gra[C]ce how sweet')
    expect(song.sections[1].body).toBe("[G]'Twas grace[C] that taught")
    expect(song.sections[2].body).toBe('Praise him\n\nPraise him again')
  })

  it('reads SongSelect .usr files', () => {
    const song = parseSongFile(
      'song.usr',
      `[File]
Type=SongSelect Import File
Version=3.0
[S A22025]
Title=Amazing Grace
Author=John Newton
Copyright=Public Domain
Fields=Verse 1/tChorus
Words=Amazing grace/nHow sweet the sound/tPraise him/nPraise him`
    )
    expect(song.ccliNumber).toBe('22025')
    expect(labels(song)).toEqual(['verse1', 'chorus'])
    expect(song.sections[0].body).toBe('Amazing grace\nHow sweet the sound')
  })

  it('reads SongBeamer .sng files', () => {
    const song = parseSongFile(
      'song.sng',
      `#LangCount=1
#Title=Amazing Grace
#Author=John Newton
#VerseOrder=Verse 1,Refrain,Verse 1
---
Verse 1
Amazing grace
how sweet
--
the sound
---
Refrain
Praise him`
    )
    expect(song.title).toBe('Amazing Grace')
    expect(labels(song)).toEqual(['verse1', 'chorus', 'verse1'])
    expect(song.sections[0].body).toBe('Amazing grace\nhow sweet\n\nthe sound')
  })

  it('turns RTF slide text into plain text', () => {
    expect(rtfToText('{\\rtf1\\ansi\\ansicpg1250{\\fonttbl{\\f0 Arial;}}\\f0 \\u337?r\\u369?l \\par M\\\'e1sodik sor}')).toBe('őrűl\nMásodik sor')
  })

  it('explains files it cannot read', () => {
    expect(() => parseSongFile('song.pro', 'abc\u0000def')).toThrow(/ProPresenter 7/)
  })
})

describe('text helpers', () => {
  it('reads UTF-8 and falls back to the Central European code page', () => {
    expect(decodeText(new TextEncoder().encode('Áldott légy ő'))).toBe('Áldott légy ő')
    // "Áldott ő" in Windows-1250
    expect(decodeText(new Uint8Array([0xc1, 0x6c, 0x64, 0x6f, 0x74, 0x74, 0x20, 0xf5]))).toBe('Áldott ő')
    // "ș" in UTF-16 with a byte order mark
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x19, 0x02]))).toBe('ș')
  })

  it('guesses the language', () => {
    expect(detectLanguage('Áldott légy, Uram, örökké, hűséged sosem múlik el')).toBe('hu')
    expect(detectLanguage('Sfânt, sfânt ești Tu, îndurarea Ta nu piere')).toBe('ro')
    expect(detectLanguage('Amazing grace how sweet the sound that saved a wretch like me')).toBe('en')
  })
})

describe('whole song as text', () => {
  it('round-trips and keeps section ids', () => {
    const sections = [
      { id: 'a', type: 'verse' as const, number: 1, label: '', body: '[G]One\ntwo' },
      { id: 'b', type: 'chorus' as const, number: null, label: '', body: 'Three\n\nfour' },
      { id: 'c', type: 'tag' as const, number: null, label: 'Ending (quiet)', body: 'five' }
    ]
    const text = sectionsToText(sections)
    expect(textToSections(text, sections, id)).toEqual(sections)
    const edited = textToSections(text.replace('Three', 'Three!') + '\n\n[Bridge]\nsix', sections, () => 'new')
    expect(edited.map((s) => s.id)).toEqual(['a', 'b', 'c', 'new'])
  })
})
