import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { decodeText } from '../src/main/bible/import/common'
import { parseBibleFiles } from '../src/main/bible/import'

const enc = (s: string): Uint8Array => new TextEncoder().encode(s)
const file = (name: string, text: string) => ({ name, bytes: enc(text) })

const zefania = `<?xml version="1.0" encoding="utf-8"?>
<XMLBIBLE xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" biblename="Károli 1908 (test)">
  <INFORMATION>
    <title>Károli Gáspár fordítása</title>
    <identifier>KAR</identifier>
    <language>HUN</language>
    <rights>Public domain</rights>
  </INFORMATION>
  <BIBLEBOOK bnumber="43" bname="János" bsname="Jn">
    <CHAPTER cnumber="3">
      <VERS vnumber="16">Mert úgy szerette Isten e világot, hogy az ő egyszülött Fiát adta,<NOTE>lábjegyzet</NOTE> hogy valaki hiszen ő benne, el ne vesszen, hanem örök élete legyen.</VERS>
      <VERS vnumber="17"><gr str="3756">Mert</gr> nem azért küldte az Isten az ő Fiát a világra,<BR/>hogy kárhoztassa a világot.</VERS>
    </CHAPTER>
  </BIBLEBOOK>
  <BIBLEBOOK bnumber="19" bname="Zsoltárok" bsname="Zsolt">
    <CHAPTER cnumber="23">
      <VERS vnumber="1">Az Úr az én pásztorom; nem szűkölködöm.</VERS>
    </CHAPTER>
  </BIBLEBOOK>
</XMLBIBLE>`

const osisContainers = `<?xml version="1.0" encoding="UTF-8"?>
<osis xmlns="http://www.bibletechnologies.net/2003/OSIS/namespace">
<osisText osisIDWork="KJV" xml:lang="en">
<header><work osisWork="KJV"><title>King James Version (1769)</title><rights>Public domain</rights></work></header>
<div type="book" osisID="Gen">
<title type="main" short="Genesis">THE FIRST BOOK OF MOSES CALLED GENESIS</title>
<chapter osisID="Gen.1">
<verse osisID="Gen.1.1">In the beginning <w lemma="strong:H430">God</w> created the heaven and the earth.</verse>
<verse osisID="Gen.1.2">And the earth was without form, and void;<note type="study">Or, empty</note> and darkness was upon the face of the deep.</verse>
</chapter>
</div>
</osisText>
</osis>`

const osisMilestones = `<?xml version="1.0" encoding="UTF-8"?>
<osis><osisText osisIDWork="TEST" xml:lang="ro">
<div type="book" osisID="John"><chapter sID="John.3" osisID="John.3"/>
<title type="section">Nicodim</title>
<verse sID="John.3.16" osisID="John.3.16"/>Fiindcă atât de mult a iubit Dumnezeu lumea, <transChange type="added">că</transChange> a dat pe singurul Lui Fiu,<verse eID="John.3.16"/>
<p><verse sID="John.3.17" osisID="John.3.17"/>Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume<lb/>ca să judece lumea.<verse eID="John.3.17"/></p>
<chapter eID="John.3"/></div>
</osisText></osis>`

const usfmJohn = `\\id JHN Test
\\h Ioan
\\toc1 Evanghelia după Ioan
\\toc3 In
\\mt1 Evanghelia după Ioan
\\c 3
\\s1 Nicodim
\\p
\\v 16 Fiindcă atât de mult a iubit \\nd Dumnezeu\\nd* lumea,\\f + \\fr 3:16 \\ft o notă\\f* că a dat pe singurul Lui Fiu,
\\q1 pentru ca oricine crede în \\w El|strong="G846"\\w* să nu piară,
\\v 17 Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume.\\x - \\xo 3:17 \\xt Lc 9:56\\x*
`

const usfmPsalm = `\\id PSA
\\h Psalmii
\\c 23
\\d Un psalm al lui David.
\\q1
\\v 1 Domnul este Păstorul meu: nu voi duce lipsă de nimic.
`

describe('Bible import', () => {
  it('reads Zefania XML with metadata, skipping notes', () => {
    const bible = parseBibleFiles([file('karoli.xml', zefania)])
    expect(bible.format).toBe('Zefania XML')
    expect(bible.name).toBe('Károli 1908 (test)')
    expect(bible.abbrev).toBe('KAR')
    expect(bible.language).toBe('hu')
    expect(bible.copyright).toBe('Public domain')
    expect(bible.books.map((b) => b.osis)).toEqual(['Ps', 'John'])
    const john = bible.books[1]
    expect(john.name).toBe('János')
    expect(john.verses[0].text).toBe(
      'Mert úgy szerette Isten e világot, hogy az ő egyszülött Fiát adta, hogy valaki hiszen ő benne, el ne vesszen, hanem örök élete legyen.'
    )
    expect(john.verses[1].text).toBe('Mert nem azért küldte az Isten az ő Fiát a világra, hogy kárhoztassa a világot.')
  })

  it('reads OSIS with container verses', () => {
    const bible = parseBibleFiles([file('kjv.osis.xml', osisContainers)])
    expect(bible.format).toBe('OSIS')
    expect(bible.name).toBe('King James Version (1769)')
    expect(bible.abbrev).toBe('KJV')
    expect(bible.language).toBe('en')
    const gen = bible.books[0]
    expect(gen.name).toBe('Genesis')
    expect(gen.verses.map((v) => v.text)).toEqual([
      'In the beginning God created the heaven and the earth.',
      'And the earth was without form, and void; and darkness was upon the face of the deep.'
    ])
  })

  it('reads OSIS with milestone verses and leaves headings out', () => {
    const bible = parseBibleFiles([file('test.xml', osisMilestones)])
    const john = bible.books[0]
    expect(john.osis).toBe('John')
    expect(john.verses).toEqual([
      { chapter: 3, verse: 16, text: 'Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu,' },
      { chapter: 3, verse: 17, text: 'Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume ca să judece lumea.' }
    ])
    expect(bible.language).toBe('ro')
  })

  it('reads OpenSong XML', () => {
    const xml = `<?xml version="1.0"?><bible><b n="Genesis"><c n="1"><v n="1">In the beginning God created the heaven and the earth.</v></c></b><b n="Ioan"><c n="1"><v n="1">La început era Cuvântul.</v></c></b></bible>`
    const bible = parseBibleFiles([file('opensong.xmm.xml', xml)])
    expect(bible.format).toBe('OpenSong')
    expect(bible.books.map((b) => b.osis)).toEqual(['Gen', 'John'])
  })

  it('reads USFM files, leaving out notes, headings and word attributes', () => {
    const bible = parseBibleFiles([file('44JHN.usfm', usfmJohn), file('19PSA.SFM', usfmPsalm)])
    expect(bible.format).toBe('USFM')
    expect(bible.books.map((b) => [b.osis, b.name])).toEqual([
      ['Ps', 'Psalmii'],
      ['John', 'Ioan']
    ])
    const john = bible.books[1]
    expect(john.short).toBe('In')
    expect(john.verses[0].text).toBe(
      'Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu, pentru ca oricine crede în El să nu piară,'
    )
    expect(john.verses[1].text).toBe('Dumnezeu, în adevăr, n-a trimis pe Fiul Său în lume.')
    expect(bible.books[0].verses).toEqual([{ chapter: 23, verse: 1, text: 'Domnul este Păstorul meu: nu voi duce lipsă de nimic.' }])
    expect(bible.language).toBe('ro')
  })

  it('reads USFM inside a zip, as eBible.org ships it', () => {
    const zip = zipSync({ 'ronbible_usfm/44JHN.usfm': enc(usfmJohn), '__MACOSX/._44JHN.usfm': enc('junk') })
    const bible = parseBibleFiles([{ name: 'ronbible_usfm.zip', bytes: zip }])
    expect(bible.name).toBe('ronbible_usfm')
    expect(bible.books[0].verses).toHaveLength(2)
  })

  it('decodes older Central European files', () => {
    // "Áldott" in Windows-1250, with an XML declaration.
    const head = enc('<?xml version="1.0" encoding="windows-1250"?><x>')
    const bytes = new Uint8Array([...head, 0xc1, 0x6c, 0x64, 0x6f, 0x74, 0x74, ...enc('</x>')])
    expect(decodeText(bytes)).toContain('Áldott')
    // Undeclared and not valid UTF-8: "ő" is 0xF5 in Windows-1250.
    expect(decodeText(new Uint8Array([0x61, 0xf5]))).toBe('aő')
  })

  it('explains files it cannot read', () => {
    expect(() => parseBibleFiles([file('song.xml', '<song><lyrics/></song>')])).toThrow(/root is <song>/)
    expect(() => parseBibleFiles([file('notes.txt', 'hello')])).toThrow(/does not look like/)
  })
})
