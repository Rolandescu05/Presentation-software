import type { ReactNode } from 'react'

const copy: Record<string, { title: string; body: string }> = {
  songs: {
    title: 'Song editor',
    body: 'Writing songs with sections, chords and arrangements comes in the next phase. For now the library has three demo songs to present.'
  },
  bible: {
    title: 'Bible',
    body: 'Importing translations and looking up passages such as “Jn 3:16”, “Zsolt 23” or “Ioan 3 16-18” comes in a later phase. Use Quick text in Present to show a verse today.'
  },
  slides: {
    title: 'Custom slides',
    body: 'The slide canvas, themes and announcement loops come in a later phase. Use Quick text in Present for announcements today.'
  }
}

export function ComingSoon({ mode }: { mode: 'songs' | 'bible' | 'slides' }): ReactNode {
  const { title, body } = copy[mode]
  return (
    <div className="coming-soon">
      <h1>{title}</h1>
      <p>{body}</p>
    </div>
  )
}
