import { useState, type ReactNode } from 'react'
import { ALL_KEYS } from '@shared/chords'
import { LANGUAGES } from '@shared/text'
import type { Song } from '@shared/types'
import { useEditor } from '../../editorStore'
import { useApp } from '../../store'

export function DetailsTab(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const update = useEditor((s) => s.update)
  const folders = useApp((s) => s.library?.folders ?? [])
  const [tags, setTags] = useState(draft.tags.join(', '))
  const set = (patch: Partial<Song>, key: string): void => update((song) => ({ ...song, ...patch }), key)

  return (
    <div className="tab-body details-grid">
      <label className="field span-2">
        <span>Title</span>
        <input value={draft.title} onChange={(e) => set({ title: e.target.value }, 'title')} placeholder="Song title" />
      </label>
      <label className="field span-2">
        <span>Authors</span>
        <input value={draft.authors} onChange={(e) => set({ authors: e.target.value }, 'authors')} placeholder="Words and music, separated by commas" />
      </label>
      <label className="field span-2">
        <span>Copyright</span>
        <input value={draft.copyright} onChange={(e) => set({ copyright: e.target.value }, 'copyright')} placeholder="© 2001 Publisher, or Public domain" />
      </label>
      <label className="field">
        <span>CCLI song number</span>
        <input value={draft.ccliNumber} inputMode="numeric" onChange={(e) => set({ ccliNumber: e.target.value.replace(/[^\d]/g, '') }, 'ccli')} />
      </label>
      <label className="field">
        <span>Language</span>
        <select value={draft.language} onChange={(e) => set({ language: e.target.value }, 'language')}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Key</span>
        <select value={draft.defaultKey} onChange={(e) => set({ defaultKey: e.target.value }, 'key')}>
          <option value="">Not set</option>
          {(ALL_KEYS.includes(draft.defaultKey) || !draft.defaultKey ? ALL_KEYS : [draft.defaultKey, ...ALL_KEYS]).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Tempo (BPM)</span>
        <input
          type="number"
          min={20}
          max={300}
          value={draft.tempo ?? ''}
          onChange={(e) => set({ tempo: e.target.value ? Number(e.target.value) : null }, 'tempo')}
        />
      </label>
      <label className="field">
        <span>Folder</span>
        <select value={draft.folderId ?? ''} onChange={(e) => set({ folderId: e.target.value || null }, 'folder')}>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.parentId ? '— ' : ''}
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Tags</span>
        <input
          value={tags}
          placeholder="e.g. Christmas, Communion"
          onChange={(e) => {
            setTags(e.target.value)
            set({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) }, 'tags')
          }}
        />
      </label>
    </div>
  )
}
