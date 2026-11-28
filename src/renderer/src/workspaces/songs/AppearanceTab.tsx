import type { ReactNode } from 'react'
import { defaultSongStyle, type SongStyle, type SongTheme } from '@shared/types'
import { BackgroundView } from '../../components/Background'
import { openMenuAt } from '../../components/ContextMenu'
import { toast } from '../../components/Dialogs'
import { defaultTheme } from '../../components/slide-theme'
import { useEditor } from '../../editorStore'
import { BackgroundPicker } from '../../media/BackgroundPicker'
import { sameStyle, saveStyleAsTheme, themeMenu } from '../../songActions'
import { useApp } from '../../store'
import { Icon } from '../../components/Icon'

const TEXT_COLOURS = ['#ffffff', '#f5efe4', '#ffe9a8', '#cfe6ff', '#111111']

/** A small picture of a theme: its background with "Aa" in its text colour. */
function ThemeCard(props: { theme: SongTheme; on: boolean; onApply(): void; current: SongStyle }): ReactNode {
  const { theme, on, onApply, current } = props
  const style = theme.style
  return (
    <button
      className={`theme-card ${on ? 'on' : ''}`}
      onClick={onApply}
      onContextMenu={(e) => {
        e.preventDefault()
        openMenuAt(e, themeMenu(theme, current))
      }}
      title={`Apply “${theme.name}”. Right-click to update, rename or delete it.`}
      aria-pressed={on}
    >
      <span className="theme-thumb" style={{ color: style.textColour ?? defaultTheme.textColour }}>
        {/* Pictures and videos from the background library show as a still. */}
        <BackgroundView bg={style.background} fallback={defaultTheme.background} still />
        <span className="theme-aa">{style.uppercase ? 'AA' : 'Aa'}</span>
      </span>
      <span className="theme-name">{theme.name}</span>
    </button>
  )
}

export function AppearanceTab(): ReactNode {
  const draft = useEditor((s) => s.draft)!
  const update = useEditor((s) => s.update)
  const copiedStyle = useApp((s) => s.copiedStyle)
  const copyStyle = useApp((s) => s.copyStyle)
  const themes = useApp((s) => s.themes)
  const style = draft.style
  const set = (patch: Partial<SongStyle>, key = ''): void => update((song) => ({ ...song, style: { ...song.style, ...patch } }), key)

  return (
    <div className="tab-body appearance">
      <p className="hint">This look is used for this song on the audience TVs. The Stage screen keeps its own clear layout.</p>

      <section className="setting">
        <h3>Theme</h3>
        <div className="theme-row">
          {themes.map((t) => (
            <ThemeCard
              key={t.id}
              theme={t}
              current={style}
              on={sameStyle(t.style, style)}
              onApply={() => {
                update((song) => ({ ...song, style: { ...t.style } }))
                toast(`Theme “${t.name}” applied. Ctrl+Z undoes it.`)
              }}
            />
          ))}
          <button className="theme-card add" onClick={() => void saveStyleAsTheme(style)} title="Save the settings below as a theme you can apply to other songs">
            <span className="theme-thumb">
              <Icon name="add" size={18} />
            </span>
            <span className="theme-name">Save as theme…</span>
          </button>
        </div>
        {themes.length === 0 && (
          <p className="hint">
            Set up the font and background below, then save it as a theme. Apply it to other songs here in one click, or
            right-click a folder to give all its songs the same look.
          </p>
        )}
      </section>

      <section className="setting">
        <h3>Font size</h3>
        <div className="setting-row">
          <label className="radio">
            <input type="radio" checked={style.fontSize === null} onChange={() => set({ fontSize: null })} />
            Automatic ({defaultTheme.maxFontSize} px, smaller when a slide is long)
          </label>
          <label className="radio">
            <input type="radio" checked={style.fontSize !== null} onChange={() => set({ fontSize: style.fontSize ?? 110 })} />
            Custom
          </label>
        </div>
        {style.fontSize !== null && (
          <div className="setting-row">
            <input
              type="range"
              min={40}
              max={180}
              step={2}
              value={style.fontSize}
              onChange={(e) => set({ fontSize: Number(e.target.value) }, 'fontSize')}
              aria-label="Font size"
            />
            <input
              type="number"
              className="narrow"
              min={24}
              max={200}
              value={style.fontSize}
              onChange={(e) => set({ fontSize: Number(e.target.value) || null }, 'fontSize')}
              aria-label="Font size in pixels"
            />
            <span className="muted">px on a 1920×1080 screen. Long slides still shrink to fit.</span>
          </div>
        )}
      </section>

      <section className="setting">
        <h3>Lines per slide</h3>
        <div className="setting-row">
          <select value={style.linesPerSlide ?? ''} onChange={(e) => set({ linesPerSlide: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Automatic (up to 4)</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                Up to {n}
              </option>
            ))}
          </select>
          <span className="muted">Longer sections are split evenly. A blank line in the lyrics always starts a new slide.</span>
        </div>
      </section>

      <section className="setting">
        <h3>Text</h3>
        <div className="setting-row">
          <button className={`swatch text ${style.textColour === null ? 'on' : ''}`} onClick={() => set({ textColour: null })}>
            Default
          </button>
          {TEXT_COLOURS.map((c) => (
            <button
              key={c}
              className={`swatch ${style.textColour === c ? 'on' : ''}`}
              style={{ background: c }}
              aria-label={`Text colour ${c}`}
              onClick={() => set({ textColour: c })}
            />
          ))}
          <input type="color" value={style.textColour ?? '#ffffff'} onChange={(e) => set({ textColour: e.target.value }, 'textColour')} aria-label="Custom text colour" />
          <label className="check">
            <input type="checkbox" checked={style.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} />
            ALL CAPS
          </label>
        </div>
      </section>

      <section className="setting">
        <h3>Background</h3>
        <BackgroundPicker value={style.background} onChange={(background, key) => set({ background }, key)} defaultLabel="Default" />
        <p className="hint">The song’s own background wins over the one picked in Present while the song is live. Leave it on Default to follow Present.</p>
      </section>

      <div className="setting-row footer-actions">
        <button className="secondary" onClick={() => set({ ...defaultSongStyle })}>
          Reset to the default look
        </button>
        <button
          className="secondary"
          onClick={() => {
            copyStyle(style)
            toast('Look copied. Paste it here on another song, or right-click a song › Paste look.')
          }}
        >
          Copy look
        </button>
        <button className="secondary" disabled={!copiedStyle} onClick={() => copiedStyle && set({ ...copiedStyle })}>
          Paste look
        </button>
      </div>
    </div>
  )
}
