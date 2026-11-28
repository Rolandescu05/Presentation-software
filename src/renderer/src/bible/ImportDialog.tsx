import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ImportMeta } from '@shared/bible/types'

export const LANGUAGES: { code: string; label: string }[] = [
  { code: 'hu', label: 'Hungarian' },
  { code: 'ro', label: 'Romanian' },
  { code: 'en', label: 'English' },
  { code: 'de', label: 'German' },
  { code: 'sk', label: 'Slovak' },
  { code: 'uk', label: 'Ukrainian' },
  { code: 'rom', label: 'Romani' }
]

export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? (code ? code.toUpperCase() : 'Unknown')
}

interface Props {
  title: string
  /** Facts about the file, shown above the form. */
  summary?: ReactNode
  initial: ImportMeta
  saveLabel: string
  busy?: boolean
  /** Shown at the left of the buttons, e.g. a Remove action. */
  extra?: ReactNode
  onSave(meta: ImportMeta): void
  onCancel(): void
}

/** Name, abbreviation, language and copyright of a translation: when importing, and later to edit them. */
export function TranslationDialog({ title, summary, initial, saveLabel, busy, extra, onSave, onCancel }: Props): ReactNode {
  const [meta, setMeta] = useState(initial)
  const first = useRef<HTMLInputElement>(null)
  const known = LANGUAGES.some((l) => l.code === meta.language)
  useEffect(() => first.current?.select(), [])
  const field = (key: keyof ImportMeta) => ({
    value: meta[key],
    onChange: (e: { target: { value: string } }) => setMeta({ ...meta, [key]: e.target.value })
  })
  const valid = meta.name.trim() !== '' && meta.abbrev.trim() !== ''

  return (
    <div className="bible-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        className="bible-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && !busy) onSave(meta)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onCancel()
          }
        }}
      >
        <h2>{title}</h2>
        {summary}
        <div className="bible-form">
          <label>
            <span>Name</span>
            <input ref={first} {...field('name')} required />
          </label>
          <label>
            <span>Abbreviation</span>
            <input {...field('abbrev')} maxLength={12} required />
          </label>
          <label>
            <span>Language</span>
            <select
              value={known ? meta.language : 'other'}
              onChange={(e) => setMeta({ ...meta, language: e.target.value === 'other' ? '' : e.target.value })}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
              <option value="other">Other…</option>
            </select>
          </label>
          {!known && (
            <label>
              <span>Language code</span>
              <input {...field('language')} placeholder="e.g. sr, pl" maxLength={8} />
            </label>
          )}
          <label className="wide">
            <span>Copyright or licence</span>
            <input {...field('copyright')} placeholder="e.g. Public domain" />
          </label>
        </div>
        <div className="bible-dialog-actions">
          {extra}
          <span className="bible-dialog-spacer" />
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!valid || busy}>
            {busy ? 'Saving…' : saveLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
