import type { SectionType } from '@shared/types'

interface SeedSong {
  folder: string
  title: string
  authors: string
  copyright: string
  defaultKey: string
  language: string
  sections: { type: SectionType; number: number | null; body: string }[]
  /** Indexes into sections. */
  arrangement: number[]
}

/**
 * Demo content for a fresh library. The Hungarian and Romanian songs are short
 * original texts written for testing diacritics; Amazing Grace is public domain.
 */
export const seedFolders = ['Hungarian', 'Romanian', 'English']

export const seedSongs: SeedSong[] = [
  {
    folder: 'Hungarian',
    title: 'Csendes reggel (demo)',
    authors: 'Demo text',
    copyright: '',
    defaultKey: 'D',
    language: 'hu',
    sections: [
      {
        type: 'verse',
        number: 1,
        body: `[D]Csendes reggel, [G]fény ragyog,
[D]Hálát adva [A]itt vagyok.
[G]Szívem újra [D]dalra kel,
[Em]Ő az, aki [A]átölel.`
      },
      {
        type: 'chorus',
        number: null,
        body: `[G]Áldott légy, [D]Uram, örökké,
[A]Hűséged sosem [Bm]múlik el.
[G]Felhők fölött is [D]őrzöl engem,
[A]Szívem Neked [D]énekel.`
      },
      {
        type: 'verse',
        number: 2,
        body: `[D]Hosszú úton, [G]völgyön át
[D]Hallom halk és [A]hű szavát.
[G]Bűnöm elvetted [D]rég, Uram,
[Em]Békességem [A]Benned van.`
      },
      {
        type: 'bridge',
        number: null,
        body: `[Bm]Mindenható, [G]szent az Ő neve,
[D]Zengje ég és [A]föld kereke.`
      }
    ],
    arrangement: [0, 1, 2, 1, 3, 1]
  },
  {
    folder: 'Romanian',
    title: 'Lumină în zori (demo)',
    authors: 'Demo text',
    copyright: '',
    defaultKey: 'C',
    language: 'ro',
    sections: [
      {
        type: 'verse',
        number: 1,
        body: `[C]Lumină în zori, [F]cântec nou,
[C]Inima mea Îți [G]dă ecou.
[Am]Ești credincios în [F]orice zi,
[C]Pe Tine, [G]Doamne, Te voi [C]slăvi.`
      },
      {
        type: 'chorus',
        number: null,
        body: `[F]Sfânt, sfânt ești [C]Tu,
[G]Îndurarea Ta nu [Am]piere.
[F]Mâna Ta mă ține [C]acum,
[G]Ești tăria mea și-a mea [C]putere.`
      },
      {
        type: 'verse',
        number: 2,
        body: `[C]Când drumul e [F]greu și-ntunecat,
[C]Țin minte cât m-ai [G]iubit și iertat.
[Am]Pașii mei îi [F]porți mereu,
[C]Ești Păstorul [G]meu, Dumnezeu.`
      }
    ],
    arrangement: [0, 1, 2, 1, 1]
  },
  {
    folder: 'English',
    title: 'Amazing Grace',
    authors: 'John Newton',
    copyright: 'Public domain',
    defaultKey: 'G',
    language: 'en',
    sections: [
      {
        type: 'verse',
        number: 1,
        body: `A[G]mazing grace, how [C]sweet the [G]sound,
That saved a wretch like [D]me.
I [G]once was lost, but [C]now am [G]found,
Was [Em]blind, but [D]now I [G]see.`
      },
      {
        type: 'verse',
        number: 2,
        body: `'Twas [G]grace that taught my [C]heart to [G]fear,
And grace my fears re[D]lieved.
How [G]precious did that [C]grace ap[G]pear
The [Em]hour I [D]first be[G]lieved.`
      },
      {
        type: 'verse',
        number: 3,
        body: `Through [G]many dangers, [C]toils and [G]snares
I have already [D]come;
'Tis [G]grace hath brought me [C]safe thus [G]far,
And [Em]grace will [D]lead me [G]home.`
      }
    ],
    arrangement: [0, 1, 2]
  }
]
