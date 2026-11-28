import { useEffect, useState, type ReactNode } from 'react'
import { stripChords } from '@shared/chordpro'
import { sectionColour } from '@shared/sections'
import type { LiveState } from '@shared/types'
import { ChordLine } from './ChordLine'
import { useFitText } from './useFitText'

function useClock(): string {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

/**
 * The stage output for singers and musicians: current slide with chords,
 * the next slide, section, clock and a private message line.
 */
export function StageScreen({ live }: { live: LiveState }): ReactNode {
  const clock = useClock()
  const slide = live.slide
  const next = live.nextSlide
  const { ref } = useFitText<HTMLDivElement>(`${slide?.id}:${slide?.lines.join('\n')}:${live.stageMessage ? 'msg' : ''}`, 96, 36)
  const colour = sectionColour(slide?.sectionType ?? null)

  return (
    <div className="stage">
      <header className="stage-top">
        <div className="stage-section">
          {slide && <span className="stage-chip" style={{ background: colour }} />}
          <span>{slide ? slide.label : 'Nothing live'}</span>
          {live.itemTitle && <span className="stage-title">{live.itemTitle}</span>}
        </div>
        <div className="stage-flags">
          {live.black && <span className="stage-flag">Black</span>}
          {live.logo && <span className="stage-flag">Logo</span>}
          {live.textCleared && <span className="stage-flag">Text cleared</span>}
        </div>
        <div className="stage-clock">{clock}</div>
      </header>

      <div className="stage-current" ref={ref} style={{ borderColor: colour }}>
        {slide?.scripture
          ? // Bible text has no chords, and square brackets in it are not chord marks.
            slide.lines.map((line, i) => (
              <div key={i} className="stage-scripture">
                {line}
              </div>
            ))
          : slide?.lines.map((line, i) => <ChordLine key={i} line={line} />)}
      </div>

      {live.stageMessage && <div className="stage-message">{live.stageMessage}</div>}
      {!live.stageMessage && <div />}

      <footer className="stage-bottom">
        <div className="stage-next">
          <span className="stage-next-label">
            Next{next ? `: ${next.label}` : ''}
          </span>
          <span className="stage-next-text">
            {next ? next.lines.map(stripChords).slice(0, 2).join(' / ') : 'End of item'}
          </span>
        </div>
      </footer>
    </div>
  )
}
