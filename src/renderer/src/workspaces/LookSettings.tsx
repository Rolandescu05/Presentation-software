import { useState, type ReactNode } from 'react'
import { emptyLiveState, type Look } from '@shared/types'
import { AudienceScreen } from '../components/AudienceSlide'
import { Scaled } from '../components/Scaled'
import { BackgroundPicker } from '../media/BackgroundPicker'
import { MediaGrid } from '../media/MediaGrid'
import { useApp } from '../store'

/** Settings › Look: the logo screen, fades between slides and backgrounds, Bible references and stage presets. */
export function LookSettings(): ReactNode {
  const look = useApp((s) => s.live.look)
  const patch = useApp((s) => s.patch)
  const set = (change: Partial<Look>): void => patch({ look: { ...look, ...change } })
  const setLogo = (change: Partial<Look['logo']>): void => set({ logo: { ...look.logo, ...change } })
  // Typed one per line; kept as typed until the box loses focus, so blank lines can be added while typing.
  const [presets, setPresets] = useState<string | null>(null)

  return (
    <section className="look-settings" aria-labelledby="look-heading">
      <h1 id="look-heading" className="settings-subhead" data-section="look">
        Look
      </h1>
      <p className="settings-lead">What the TVs show between songs, how slides change, and the stage shortcuts.</p>

      <div className="settings-card">
        <div className="output-row" id="settings-logo" data-section="logo">
          <div>
            <h2>Logo screen</h2>
            <p>
              Shown with <kbd>L</kbd> or <kbd>F4</kbd>, for example between songs or before the service.
            </p>
            <div className="look-fields">
              <label className="stack-field">
                <span>Main line</span>
                <input value={look.logo.text} onChange={(e) => setLogo({ text: e.target.value })} placeholder="e.g. the church's name" />
              </label>
              <label className="stack-field">
                <span>Second line</span>
                <input value={look.logo.subtitle} onChange={(e) => setLogo({ subtitle: e.target.value })} placeholder="e.g. Isten hozott · Bine ați venit" />
              </label>
            </div>
            <h3 className="look-label">Picture (optional, e.g. the church logo)</h3>
            <MediaGrid
              imagesOnly
              selected={look.logo.image}
              onPick={(item) => setLogo({ image: item.file })}
              leading={
                <button className={`media-tile ${look.logo.image === null ? 'on' : ''}`} onClick={() => setLogo({ image: null })}>
                  <span className="media-thumb plain">None</span>
                  <span className="media-name">No picture</span>
                </button>
              }
            />
            <h3 className="look-label">Background</h3>
            <BackgroundPicker value={look.logo.background} onChange={(background) => setLogo({ background })} defaultLabel="Theme" />
          </div>
          <div className="look-preview">
            <Scaled className="monitor-canvas preview">
              <AudienceScreen live={{ ...emptyLiveState, look, logo: true }} still />
            </Scaled>
          </div>
        </div>

        <div className="output-row" id="settings-transitions" data-section="transitions">
          <div>
            <h2>Transitions</h2>
            <p>How long the TVs take to fade from one slide or background to the next. 0 switches at once.</p>
          </div>
          <div className="output-control">
            <label className="inline-field grow">
              <span>Text</span>
              <input type="range" min={0} max={1500} step={50} value={look.textFadeMs} onChange={(e) => set({ textFadeMs: Number(e.target.value) })} />
              <span className="muted">{look.textFadeMs} ms</span>
            </label>
            <label className="inline-field grow">
              <span>Background</span>
              <input type="range" min={0} max={3000} step={100} value={look.backgroundFadeMs} onChange={(e) => set({ backgroundFadeMs: Number(e.target.value) })} />
              <span className="muted">{look.backgroundFadeMs} ms</span>
            </label>
          </div>
        </div>

        <div className="output-row" id="settings-bible-references" data-section="bible-references">
          <div>
            <h2>Bible references</h2>
            <p>Where “János 3,16” sits on Bible slides. With several translations, each one shows its own reference.</p>
          </div>
          <div className="output-control">
            <div className="segmented">
              <button className={look.scriptureReference === 'top' ? 'on' : ''} onClick={() => set({ scriptureReference: 'top' })}>
                Above the text
              </button>
              <button className={look.scriptureReference === 'bottom' ? 'on' : ''} onClick={() => set({ scriptureReference: 'bottom' })}>
                Below the text
              </button>
            </div>
          </div>
        </div>

        <div className="output-row" id="settings-stage-messages" data-section="stage-messages">
          <div>
            <h2>Quick stage messages</h2>
            <p>The buttons under the stage message box in Present. One per line, up to 12.</p>
          </div>
          <div className="output-control">
            <textarea
              rows={6}
              value={presets ?? look.stagePresets.join('\n')}
              onChange={(e) => setPresets(e.target.value)}
              onBlur={() => {
                if (presets === null) return
                set({ stagePresets: presets.split('\n').map((p) => p.trim()).filter(Boolean).slice(0, 12) })
                setPresets(null)
              }}
              aria-label="Quick stage messages, one per line"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
