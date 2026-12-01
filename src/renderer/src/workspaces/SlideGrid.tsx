import type { ReactNode } from 'react'
import { sectionColour } from '@shared/sections'
import { AudienceSlide } from '../components/AudienceSlide'
import { openMenuAt } from '../components/ContextMenu'
import { Scaled } from '../components/Scaled'
import { addSelectionToService, useService } from '../serviceStore'
import { AudioPlayer } from '../audio/AudioPlayer'
import { useSlides } from '../slides/slidesStore'
import { useApp } from '../store'

export function SlideGrid(): ReactNode {
  const selected = useApp((s) => s.selected)
  const song = useApp((s) => s.song)
  const previewIndex = useApp((s) => s.previewIndex)
  const liveItem = useApp((s) => s.liveItem)
  const liveIndex = useApp((s) => s.liveIndex)
  const preview = useApp((s) => s.preview)
  const goLive = useApp((s) => s.goLive)
  const arrangementId = useApp((s) => s.arrangementId)
  const setArrangement = useApp((s) => s.setArrangement)
  const openEditor = useApp((s) => s.openEditor)

  if (!selected) {
    return (
      <section className="grid-area empty">
        <p>Click an item in the service to see its slides. Add songs from Songs, and passages from Bible.</p>
      </section>
    )
  }
  const isLiveItem = liveItem?.id === selected.id
  const editDeck = (): void => {
    if (!selected.deckId) return
    useApp.getState().setMode('slides')
    void useSlides.getState().open(selected.deckId)
  }

  if (selected.audio) {
    return (
      <section className="grid-area" aria-label="Audio">
        <div className="grid-head">
          <div>
            <h1>{selected.title}</h1>
            <p className="grid-meta">Audio from the Slides library</p>
          </div>
          <div className="grid-tools">
            {!selected.serviceItemId && (
              <button className="secondary" onClick={() => addSelectionToService()} title="Add to the end of the service">
                Add to service
              </button>
            )}
          </div>
        </div>
        <AudioPlayer track={selected.audio} />
      </section>
    )
  }

  return (
    <section className="grid-area" aria-label="Slides">
      <div className="grid-head">
        <div>
          <h1>{selected.title}</h1>
          {song && song.id === selected.id && (
            <p className="grid-meta">
              {[song.authors, song.defaultKey && `Key of ${song.defaultKey}`, `${selected.slides.length} slides`]
                .filter(Boolean)
                .join(', ')}
            </p>
          )}
        </div>
        <div className="grid-tools">
          {song && song.id === selected.id && song.arrangements.length > 1 && (
            <label className="inline-field">
              <span>Arrangement</span>
              <select
                value={arrangementId ?? song.arrangements[0].id}
                onChange={(e) => {
                  setArrangement(e.target.value)
                  // The service remembers which arrangement to sing.
                  if (selected.serviceItemId) {
                    const first = song.arrangements[0].id === e.target.value
                    useService.getState().update(selected.serviceItemId, { arrangementId: first ? null : e.target.value })
                  }
                }}
              >
                {song.arrangements.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected.slides.length > 0 && !selected.serviceItemId && (
            <button className="secondary" onClick={() => addSelectionToService()} title="Add to the end of the service">
              Add to service
            </button>
          )}
          {song && song.id === selected.id && (
            <button className="secondary" onClick={() => openEditor(song.id, 'lyrics')} title="Open this song in the editor">
              Edit song
            </button>
          )}
          {selected.deckId && (
            <button className="secondary" onClick={editDeck} title="Open these slides in the Slides editor">
              Edit slides
            </button>
          )}
        </div>
      </div>
      <p className="grid-hint">Click to preview. Double-click or Enter to go live. Arrow keys step through live.</p>
      <ol className="slide-grid">
        {selected.slides.map((slide, i) => {
          const live = isLiveItem && liveIndex === i
          const previewing = previewIndex === i
          return (
            <li key={slide.id}>
              <button
                className={`thumb ${live ? 'live' : ''} ${previewing ? 'preview' : ''}`}
                onClick={() => preview(i)}
                onDoubleClick={() => goLive(i)}
                onContextMenu={(e) => {
                  if (selected.deckId) {
                    e.preventDefault()
                    openMenuAt(e, [
                      { label: 'Go live', hint: 'Double-click', onSelect: () => goLive(i) },
                      ...(selected.serviceItemId ? [] : [{ label: 'Add to service', onSelect: () => void addSelectionToService() }]),
                      'divider',
                      { label: 'Edit slides…', onSelect: editDeck }
                    ])
                    return
                  }
                  if (!song || song.id !== selected.id) return
                  e.preventDefault()
                  openMenuAt(e, [
                    { label: 'Go live', hint: 'Double-click', onSelect: () => goLive(i) },
                    { label: 'Add song to service', onSelect: () => addSelectionToService() },
                    'divider',
                    { label: 'Edit lyrics…', onSelect: () => openEditor(song.id, 'lyrics') },
                    { label: 'Edit chords…', onSelect: () => openEditor(song.id, 'chords') },
                    { label: 'Arrangements…', onSelect: () => openEditor(song.id, 'arrangement') },
                    { label: 'Font size and background…', onSelect: () => openEditor(song.id, 'appearance') }
                  ])
                }}
                aria-label={`Slide ${i + 1}, ${slide.label}${live ? ', live' : ''}`}
              >
                <Scaled className="thumb-canvas">
                  <AudienceSlide slide={slide} />
                </Scaled>
                <span className="thumb-label">
                  <span className="thumb-bar" style={{ background: sectionColour(slide.sectionType) }} />
                  <span className="thumb-num">{i + 1}</span>
                  <span className="thumb-section">{slide.label}</span>
                  {live && <span className="thumb-live">Live</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
