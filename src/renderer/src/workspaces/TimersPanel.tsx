import { useEffect, useState, type ReactNode } from 'react'
import { formatDuration, nextClockTime } from '@shared/look'
import { timerElapsed, type StageTimer } from '@shared/types'
import { toast } from '../components/Dialogs'
import { timerReading } from '../components/StageScreen'
import { useApp } from '../store'

function useTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [active])
  return now
}

const LIMITS = [0, 15, 20, 25, 30, 35, 40, 45, 50, 60]

/** Countdown on the audience screen, and the sermon timer on the stage screen. */
export function TimersPanel(): ReactNode {
  const live = useApp((s) => s.live)
  const patch = useApp((s) => s.patch)
  const [mode, setMode] = useState<'for' | 'until'>('for')
  const [minutes, setMinutes] = useState(5)
  const [until, setUntil] = useState('10:00')
  const [title, setTitle] = useState('The service starts in')
  const [limit, setLimit] = useState(30)
  const now = useTick(!!live.countdown || !!live.stageTimer?.runningSince)

  const startCountdown = (): void => {
    const endsAt = mode === 'for' ? Date.now() + Math.max(1, minutes) * 60_000 : nextClockTime(until)
    if (endsAt === null) {
      toast('Type the time as hours and minutes, e.g. 10:00')
      return
    }
    patch({ countdown: { endsAt, title: title.trim() }, textCleared: false, logo: false, black: false })
  }

  const timer = live.stageTimer
  const setTimer = (t: StageTimer | null): void => patch({ stageTimer: t })
  const running = !!timer?.runningSince
  const reading = timer ? timerReading(timer, now) : null

  return (
    <div className="monitor timers">
      <div className="monitor-head">
        <h2>Countdown</h2>
        <span className="monitor-sub">{live.countdown ? `${formatDuration(Math.ceil(Math.max(0, live.countdown.endsAt - now) / 1000) * 1000)} left, on the TVs` : 'On the audience screen'}</span>
      </div>
      <div className="timer-row">
        <div className="segmented small">
          <button className={mode === 'for' ? 'on' : ''} onClick={() => setMode('for')}>
            Minutes
          </button>
          <button className={mode === 'until' ? 'on' : ''} onClick={() => setMode('until')}>
            Until
          </button>
        </div>
        {mode === 'for' ? (
          <input
            type="number"
            className="narrow"
            min={1}
            max={180}
            value={minutes}
            onChange={(e) => setMinutes(Math.min(180, Math.max(1, Number(e.target.value) || 1)))}
            aria-label="Minutes"
          />
        ) : (
          <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} aria-label="Count down until" />
        )}
        {live.countdown ? (
          <button className="secondary" onClick={() => patch({ countdown: null })}>
            Stop
          </button>
        ) : (
          <button className="send-live" onClick={startCountdown}>
            Start
          </button>
        )}
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Line above the numbers (optional)" aria-label="Countdown title" />

      <div className="monitor-head">
        <h2>Sermon timer</h2>
        <span className={`monitor-sub timer-reading ${reading?.state ?? ''}`}>{reading ? `${reading.text} on the stage screen` : 'On the stage screen'}</span>
      </div>
      <div className="timer-row">
        <select
          value={timer ? Math.round((timer.limitMs ?? 0) / 60_000) : limit}
          onChange={(e) => {
            const value = Number(e.target.value)
            setLimit(value)
            if (timer) setTimer({ ...timer, limitMs: value ? value * 60_000 : null })
          }}
          aria-label="Planned length" title="With a length, the timer counts down and turns red when the time is up"
        >
          {LIMITS.map((m) => (
            <option key={m} value={m}>
              {m ? `${m} min` : 'Count up'}
            </option>
          ))}
        </select>
        {running ? (
          <button className="secondary" onClick={() => timer && setTimer({ ...timer, runningSince: null, elapsedMs: timerElapsed(timer) })}>
            Pause
          </button>
        ) : (
          <button
            className="send-live"
            onClick={() =>
              setTimer(timer ? { ...timer, runningSince: Date.now() } : { runningSince: Date.now(), elapsedMs: 0, limitMs: limit ? limit * 60_000 : null })
            }
          >
            {timer && timer.elapsedMs > 0 ? 'Resume' : 'Start'}
          </button>
        )}
        <button className="secondary" disabled={!timer} onClick={() => timer && setTimer({ ...timer, elapsedMs: 0, runningSince: running ? Date.now() : null })}>
          Reset
        </button>
        <button className="secondary quiet" disabled={!timer} onClick={() => setTimer(null)} title="Take the timer off the stage screen">
          Hide
        </button>
      </div>
    </div>
  )
}
