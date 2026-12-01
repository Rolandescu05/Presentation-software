import { useEffect, useState, type ReactNode } from 'react'
import { stripChords } from '@shared/chordpro'
import { sectionColour } from '@shared/sections'
import { formatDuration } from '@shared/look'
import { timerElapsed, type LiveState, type StageTimer } from '@shared/types'
import { AudienceSlide } from './AudienceSlide'
import { ChordLine } from './ChordLine'
import { useFitText } from './useFitText'

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    // Four ticks a second, so seconds turn over on time.
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  return now
}

/** What the sermon timer shows: time left when it has a planned length (over time shows +), otherwise time so far. */
export function timerReading(timer: StageTimer, now: number): { text: string; state: 'ok' | 'soon' | 'over' | 'paused' } {
  const elapsed = timerElapsed(timer, now)
  const paused = timer.runningSince === null
  if (timer.limitMs === null) return { text: formatDuration(elapsed), state: paused ? 'paused' : 'ok' }
  const left = timer.limitMs - elapsed
  if (left < 0) return { text: `+${formatDuration(-left)}`, state: 'over' }
  // Round up, so 0:00 shows only when the time is really up.
  return { text: formatDuration(Math.ceil(left / 1000) * 1000), state: paused ? 'paused' : left <= 2 * 60_000 ? 'soon' : 'ok' }
}

/**
 * The stage output for singers and musicians: current slide with chords,
 * the next slide, section, clock and a private message line.
 */
export function StageScreen({ live }: { live: LiveState }): ReactNode {
  const now = useNow()
  const clock = new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const timer = live.stageTimer ? timerReading(live.stageTimer, now) : null
  const countdownLeft = live.countdown ? Math.max(0, live.countdown.endsAt - now) : null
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
          {countdownLeft !== null && <span className="stage-flag">Countdown {formatDuration(Math.ceil(countdownLeft / 1000) * 1000)}</span>}
        </div>
        {timer && (
          <div className={`stage-timer ${timer.state}`} title="Sermon timer">
            {timer.text}
          </div>
        )}
        <div className="stage-clock">{clock}</div>
      </header>

      <div className={`stage-current ${slide?.canvas ? 'picture' : ''}`} ref={ref} style={{ borderColor: colour }}>
        {slide?.canvas ? (
          // Custom slides are shown as they look, since their layout is part of the message.
          // Drawn at a fixed scale: the stage screen is itself already scaled to its window.
          <div className="stage-picture">
            <div className="stage-picture-canvas">
              <AudienceSlide slide={slide} fallbackBackground={live.background} />
            </div>
          </div>
        ) : slide?.scripture
          ? // Bible text has no chords, and square brackets in it are not chord marks.
            slide.lines.map((line, i) => (
              <div key={i} className="stage-scripture">
                {line}
              </div>
            ))
          : slide?.lines.map((line, i) => <ChordLine key={i} line={line} />)}
      </div>

      {/* Keyed by the text, so a new message flashes to catch the eye. */}
      {live.stageMessage && (
        <div key={live.stageMessage} className="stage-message">
          {live.stageMessage}
        </div>
      )}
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
