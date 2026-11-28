import { useState, type ReactNode } from 'react'
import { AudienceScreen, AudienceSlide } from '../components/AudienceSlide'
import { DockSection } from '../components/DockSection'
import { Icon } from '../components/Icon'
import { Scaled } from '../components/Scaled'
import { toast } from '../components/Dialogs'
import { StageScreen } from '../components/StageScreen'
import { textItem, useService } from '../serviceStore'
import { useApp } from '../store'
import { TimersPanel } from './TimersPanel'

export function MonitorPanel(): ReactNode {
  const live = useApp((s) => s.live)
  const selected = useApp((s) => s.selected)
  const previewIndex = useApp((s) => s.previewIndex)
  const sendPreviewLive = useApp((s) => s.sendPreviewLive)
  const sendText = useApp((s) => s.sendText)
  const patch = useApp((s) => s.patch)
  const [message, setMessage] = useState('')
  const [text, setText] = useState('')
  const previewSlide = previewIndex !== null ? (selected?.slides[previewIndex] ?? null) : null

  return (
    <aside className="monitors" aria-label="Preview and live">
      <div className="monitor">
        <div className="monitor-head">
          <h2>Preview</h2>
          <button className="send-live" disabled={!previewSlide} onClick={sendPreviewLive}>
            <Icon name="send" size={13} />
            Send live <kbd>Enter</kbd>
          </button>
        </div>
        <Scaled className="monitor-canvas preview">
          <AudienceSlide slide={previewSlide} fallbackBackground={live.backgroundCleared ? null : live.background} />
        </Scaled>
      </div>

      <div className="monitor">
        <div className="monitor-head">
          <h2 className="live-heading">Live</h2>
          <span className="monitor-sub">{live.itemTitle || 'Nothing live'}</span>
        </div>
        <Scaled className={`monitor-canvas live ${live.slide || live.logo ? 'on' : ''}`}>
          <AudienceScreen live={live} />
        </Scaled>
      </div>

      <div className="monitor">
        <div className="monitor-head">
          <h2>Stage</h2>
          <span className="monitor-sub">Chords, next slide, messages</span>
        </div>
        <Scaled className="monitor-canvas stage-mini">
          <StageScreen live={live} />
        </Scaled>
      </div>

      <DockSection
        id="stage-message"
        title="Stage message"
        summary={live.stageMessage ? `Showing: ${live.stageMessage}` : undefined}
        active={!!live.stageMessage}
      >
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault()
            patch({ stageMessage: message.trim() })
          }}
        >
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Message to the stage, e.g. Repeat chorus"
            aria-label="Stage message"
          />
          <button type="submit">Show</button>
          <button
            type="button"
            className="quiet"
            disabled={!live.stageMessage}
            onClick={() => {
              setMessage('')
              patch({ stageMessage: '' })
            }}
          >
            Hide
          </button>
        </form>
        <div className="stage-presets" role="group" aria-label="Quick stage messages">
          {live.look.stagePresets.map((preset) => (
            <button
              key={preset}
              className={`preset ${live.stageMessage === preset ? 'on' : ''}`}
              onClick={() => {
                const on = live.stageMessage === preset
                setMessage(on ? '' : preset)
                patch({ stageMessage: on ? '' : preset })
              }}
              title={live.stageMessage === preset ? 'Showing on the stage. Click to hide.' : 'Show on the stage screen'}
            >
              {preset}
            </button>
          ))}
        </div>
      </DockSection>

      <TimersPanel />

      <DockSection id="quick-text" title="Quick text" summary="A blank line starts a new slide" defaultOpen={false} className="quick">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Type an announcement or a verse to show it now"
          aria-label="Quick text"
        />
        <div className="quick-actions">
          <button
            className="secondary"
            disabled={!text.trim()}
            title="Keep these slides in the service"
            onClick={() => {
              const title = text.trim().split('\n')[0].slice(0, 60)
              useService.getState().add([textItem(title, text.trim())])
              toast(`Added “${title}” to the service`)
            }}
          >
            Add to service
          </button>
          <button className="send-live tall" disabled={!text.trim()} onClick={() => sendText(text)}>
            <Icon name="send" size={13} />
            Send live
          </button>
        </div>
      </DockSection>
    </aside>
  )
}
