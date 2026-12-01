import { useEffect, type ReactNode } from 'react'
import { formatTrackTime, type AudioTrack } from '@shared/deck'
import { Icon } from '../components/Icon'
import { useAudio } from './audioStore'

/**
 * A big player for one track: play and pause, a position bar, fade out,
 * repeat and volume. Used in Slides and in Present.
 */
export function AudioPlayer({ track }: { track: AudioTrack }): ReactNode {
  const current = useAudio((s) => s.track)
  const playing = useAudio((s) => s.playing)
  const time = useAudio((s) => s.time)
  const duration = useAudio((s) => s.duration)
  const volume = useAudio((s) => s.volume)
  const loop = useAudio((s) => s.loop)
  const fading = useAudio((s) => s.fading)
  const sinkId = useAudio((s) => s.sinkId)
  const outputs = useAudio((s) => s.outputs)
  const player = useAudio.getState()
  const loaded = current?.id === track.id
  const otherPlaying = !loaded && playing && current

  useEffect(() => {
    void useAudio.getState().refreshOutputs()
  }, [])

  const length = loaded ? duration || track.duration : track.duration
  const position = loaded ? time : 0

  return (
    <div className="audio-player">
      <div className="audio-player-art" aria-hidden="true">
        <Icon name="audio" size={44} />
      </div>
      <h2 className="audio-player-name">{track.name}</h2>
      {otherPlaying && <p className="audio-player-note">“{current.name}” is playing. Press Play to switch to this one.</p>}

      <div className="audio-player-time">
        <span>{formatTrackTime(position)}</span>
        <input
          type="range"
          className="audio-seek"
          min={0}
          max={Math.max(1, length)}
          step={0.1}
          value={Math.min(position, length || 0)}
          disabled={!loaded}
          onChange={(e) => player.seek(Number(e.target.value))}
          aria-label="Position"
        />
        <span>-{formatTrackTime(Math.max(0, length - position))}</span>
      </div>

      <div className="audio-player-controls">
        <button
          className="icon-button big"
          title="Back to the start"
          aria-label="Back to the start"
          disabled={!loaded}
          onClick={() => player.seek(0)}
        >
          <Icon name="reset" size={18} />
        </button>
        <button
          className={`audio-play ${loaded && playing ? 'playing' : ''}`}
          onClick={() => {
            if (!loaded) player.load(track, true)
            else player.toggle()
          }}
          title={loaded && playing ? 'Pause (Space)' : 'Play (Space)'}
          aria-label={loaded && playing ? 'Pause' : 'Play'}
        >
          <Icon name={loaded && playing ? 'pause' : 'play'} size={26} />
        </button>
        <button className="icon-button big" title="Stop" aria-label="Stop" disabled={!loaded} onClick={() => player.stop()}>
          <Icon name="stop" size={17} />
        </button>
      </div>

      <div className="audio-player-options">
        <button className={`secondary small ${fading ? 'on' : ''}`} disabled={!loaded || !playing || fading} onClick={() => player.fadeOut()} title="Turn the sound down over 4 seconds, then stop">
          {fading ? 'Fading…' : 'Fade out'}
        </button>
        <button className={`secondary small ${loop ? 'on' : ''}`} onClick={() => player.setLoop(!loop)} aria-pressed={loop} title="Start again from the beginning when it ends">
          <Icon name="loop" size={14} />
          Repeat
        </button>
        <label className="audio-volume" title="Volume">
          <Icon name={volume === 0 ? 'mute' : 'volume'} size={15} />
          <input type="range" min={0} max={1} step={0.02} value={volume} onChange={(e) => player.setVolume(Number(e.target.value))} aria-label="Volume" />
          <span className="muted">{Math.round(volume * 100)}%</span>
        </label>
      </div>

      {outputs.length > 1 && (
        <label className="inline-field audio-output">
          <span>Plays on</span>
          <select value={sinkId} onChange={(e) => void player.setSink(e.target.value)}>
            <option value="">Windows default speakers</option>
            {outputs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="hint">The sound plays from this computer, not from the TVs. It keeps playing when you change tabs.</p>
    </div>
  )
}

/** A small player in the top bar while a track is loaded, so it can be paused from any tab. */
export function MiniPlayer(): ReactNode {
  const track = useAudio((s) => s.track)
  const playing = useAudio((s) => s.playing)
  const time = useAudio((s) => s.time)
  const duration = useAudio((s) => s.duration)
  const fading = useAudio((s) => s.fading)
  const player = useAudio.getState()
  if (!track || (!playing && time === 0)) return null
  return (
    <div className={`mini-player ${playing ? 'playing' : ''}`} role="group" aria-label="Audio">
      <button className="mini-play" onClick={() => player.toggle()} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}>
        <Icon name={playing ? 'pause' : 'play'} size={13} />
      </button>
      <span className="mini-name" title={track.name}>
        {track.name}
      </span>
      <span className="mini-time">-{formatTrackTime(Math.max(0, duration - time))}</span>
      <div className="mini-progress" style={{ width: `${duration ? (time / duration) * 100 : 0}%` }} />
      <button className="mini-stop" onClick={() => (playing ? player.fadeOut() : player.stop())} disabled={fading} title={playing ? 'Fade out and stop' : 'Stop'} aria-label="Stop">
        <Icon name="stop" size={12} />
      </button>
    </div>
  )
}
