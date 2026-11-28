import type { ReactNode } from 'react'

const copy: Record<string, { title: string; body: string }> = {
  songs: {
    title: 'Song editor',
    body: 'Writing songs with sections, chords and arrangements comes in the next phase. For now the library has three demo songs to present.'
  },
  slides: {
    title: 'Custom slides',
    body: 'The slide canvas, themes and announcement loops come in a later phase. Use Quick text in Present for announcements today.'
  }
}

export function ComingSoon({ mode }: { mode: 'songs' | 'slides' }): ReactNode {
  const { title, body } = copy[mode]
  return (
    <div className="coming-soon">
      <h1>{title}</h1>
      <p>{body}</p>
    </div>
  )
}
