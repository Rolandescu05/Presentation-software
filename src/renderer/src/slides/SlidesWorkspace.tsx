import { useEffect, type ReactNode } from 'react'
import { AudioPlayer } from '../audio/AudioPlayer'
import { Icon } from '../components/Icon'
import { DeckEditor } from './DeckEditor'
import { addToService, presentItem } from './SlidesLibrary'
import { SlidesLibrary } from './SlidesLibrary'
import { useSlides } from './slidesStore'

/** Asks how PowerPoint files come in: as editable slides, or as pictures that look exactly like PowerPoint. */
function ImportChoice(): ReactNode {
  const pending = useSlides((s) => s.pendingImport)
  if (!pending || !pending.paths.some((p) => /\.(pptx|ppsx)$/i.test(p))) return null
  const count = pending.paths.filter((p) => /\.(pptx|ppsx)$/i.test(p)).length
  const finish = useSlides.getState().finishImport
  return (
    <div
      className="modal-backdrop"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          void finish(null)
        }
      }}
    >
      <div className="dialog import-choice" role="dialog" aria-modal="true" aria-label="Import PowerPoint">
        <h2>Import {count === 1 ? 'a PowerPoint presentation' : `${count} PowerPoint presentations`}</h2>
        <button className="choice" autoFocus onClick={() => void finish('editable')}>
          <span className="choice-title">Editable slides</span>
          <span className="choice-body">Text, pictures and backgrounds come in where they were, and you can change them here. Charts, SmartArt and animations are left out.</span>
        </button>
        <button className="choice" disabled={!pending.powerPoint} onClick={() => void finish('pictures')}>
          <span className="choice-title">Exactly as in PowerPoint</span>
          <span className="choice-body">
            {pending.powerPoint
              ? 'Each slide comes in as a picture, so it looks exactly the same. The text cannot be changed here.'
              : 'Needs Microsoft PowerPoint on this computer. It was not found.'}
          </span>
        </button>
        <div className="dialog-actions">
          <button className="secondary" onClick={() => void finish(null)}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

function Welcome(): ReactNode {
  const store = useSlides.getState()
  return (
    <div className="editor-empty">
      <h1>Slides</h1>
      <p>Make slides with your own text and pictures, import PowerPoint presentations, and keep audio such as backing tracks, all in folders you make.</p>
      <div className="editor-empty-actions">
        <button className="primary" onClick={() => void store.newDeck()}>
          <Icon name="add" size={14} />
          New slides
        </button>
        <button className="secondary" onClick={() => void store.importFiles()}>
          <Icon name="import" size={14} />
          Import PowerPoint or audio
        </button>
        <button className="secondary" onClick={() => void store.newFolder(null)}>
          <Icon name="folder-add" size={14} />
          New folder
        </button>
      </div>
    </div>
  )
}

export function SlidesWorkspace(): ReactNode {
  const deck = useSlides((s) => s.deck)
  const track = useSlides((s) => s.track)

  useEffect(() => {
    void useSlides.getState().load()
    // Leaving the tab saves straight away.
    return () => void useSlides.getState().flush()
  }, [])

  return (
    <div className="slides-workspace">
      <SlidesLibrary />
      {deck ? (
        <DeckEditor deck={deck} />
      ) : track ? (
        <div className="audio-view">
          <div className="editor-head">
            <h1 className="audio-view-title">{track.name}</h1>
            <div className="editor-head-actions">
              <button className="secondary" onClick={() => void presentItem({ id: track.id, kind: 'audio' })}>
                Show in Present
              </button>
              <button className="secondary" onClick={() => addToService({ id: track.id, kind: 'audio', name: track.name })}>
                Add to service
              </button>
            </div>
          </div>
          <AudioPlayer track={track} />
        </div>
      ) : (
        <Welcome />
      )}
      <ImportChoice />
    </div>
  )
}
