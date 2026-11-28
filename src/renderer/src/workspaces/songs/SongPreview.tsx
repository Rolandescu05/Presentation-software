import { useMemo, useState, type ReactNode } from 'react'
import { sectionColour } from '@shared/sections'
import { buildSongSlides } from '@shared/slides'
import { emptyLiveState, type LiveState, type Song } from '@shared/types'
import { AudienceSlide } from '../../components/AudienceSlide'
import { Scaled } from '../../components/Scaled'
import { StageScreen } from '../../components/StageScreen'

/** Live preview of the song being edited, as the audience and the stage will see it. */
export function SongPreview({ song, stageFirst }: { song: Song; stageFirst: boolean }): ReactNode {
  const [choice, setChoice] = useState<'audience' | 'stage' | null>(null)
  const view = choice ?? (stageFirst ? 'stage' : 'audience')
  const [index, setIndex] = useState(0)
  const slides = useMemo(() => buildSongSlides(song), [song])
  const current = Math.min(index, Math.max(0, slides.length - 1))
  const live: LiveState = {
    ...emptyLiveState,
    itemTitle: song.title,
    slide: slides[current] ?? null,
    nextSlide: slides[current + 1] ?? null
  }

  return (
    <aside className="song-preview" aria-label="Preview">
      <div className="monitor-head">
        <div className="segmented small">
          <button className={view === 'audience' ? 'on' : ''} onClick={() => setChoice('audience')}>
            Audience
          </button>
          <button className={view === 'stage' ? 'on' : ''} onClick={() => setChoice('stage')}>
            Stage
          </button>
        </div>
        <span className="monitor-sub">{slides.length} slides</span>
      </div>
      <Scaled className="monitor-canvas preview">
        {view === 'stage' ? <StageScreen live={live} /> : <AudienceSlide slide={live.slide} />}
      </Scaled>
      <ol className="preview-list">
        {slides.map((slide, i) => (
          <li key={slide.id}>
            <button className={`preview-thumb ${i === current ? 'on' : ''}`} onClick={() => setIndex(i)}>
              <Scaled className="preview-thumb-canvas">
                <AudienceSlide slide={slide} />
              </Scaled>
              <span className="thumb-label">
                <span className="thumb-bar" style={{ background: sectionColour(slide.sectionType) }} />
                <span className="thumb-num">{i + 1}</span>
                <span className="thumb-section">{slide.label}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {slides.length === 0 && <p className="panel-note">Type some lyrics to see the slides.</p>}
    </aside>
  )
}
