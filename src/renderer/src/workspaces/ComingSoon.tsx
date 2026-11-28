import type { ReactNode } from 'react'

const copy: Record<string, { title: string; body: string }> = {
  slides: {
    title: 'Custom slides',
    body: 'The slide canvas, themes and announcement loops come in a later phase. Use Quick text in Present for announcements today.'
  }
}

export function ComingSoon({ mode }: { mode: 'slides' }): ReactNode {
  const { title, body } = copy[mode]
  return (
    <div className="coming-soon">
      <h1>{title}</h1>
      <p>{body}</p>
    </div>
  )
}
