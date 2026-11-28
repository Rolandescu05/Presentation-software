import { useRef, type ReactNode } from 'react'
import { backgroundCss } from '@shared/slides'
import { defaultSongStyle, type SongBackground, type SongStyle, type SongTheme } from '@shared/types'
import { openMenuAt } from '../../components/ContextMenu'
import { toast } from '../../components/Dialogs'
import { defaultTheme } from '../../components/slide-theme'
import { useEditor } from '../../editorStore'
import { sameStyle, saveStyleAsTheme, themeMenu } from '../../songActions'
import { useApp } from '../../store'

const SWATCHES = ['#000000', '#0e1420', '#1d2a3a', '#14261f', '#2b1a2e', '#3a2414', '#f5efe4']
const GRADIENTS: [string, string][] = [
  ['#1d2a3a', '#06080c'],
  ['#20334a', '#0b1a14'],
  ['#3a1f3d', '#0c0a14'],
  ['#4a2c12', '#120a05'],
  ['#0f3b4a', '#020a10']
]
const TEXT_COLOURS = ['#ffffff', '#f5efe4', '#ffe9a8', '#cfe6ff', '#111111']

type BackgroundKind = 'default' | SongBackground['kind']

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
      <span
        className="theme-thumb"
        style={{
          background: style.background ? backgroundCss(style.background) : defaultTheme.background,
          color: style.textColour ?? defaultTheme.textColour
        }}
      >
        {style.uppercase ? 'AA' : 'Aa'}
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
  const file = useRef<HTMLInputElement>(null)
  const style = draft.style
  const set = (patch: Partial<SongStyle>, key = ''): void => update((song) => ({ ...song, style: { ...song.style, ...patch } }), key)
  const bg = style.background
  const kind: BackgroundKind = bg?.kind ?? 'default'

  const chooseKind = (k: BackgroundKind): void => {
    if (k === 'default') set({ background: null })
    else if (k === 'colour') set({ background: { kind: 'colour', colour: bg?.kind === 'gradient' ? bg.from : '#0e1420' } })
    else if (k === 'gradient') set({ background: { kind: 'gradient', from: GRADIENTS[0][0], to: GRADIENTS[0][1] } })
    else file.current?.click()
  }

  const pickImage = async (f: File | undefined): Promise<void> => {
    if (!f) return
    try {
      const name = await window.api.saveMedia(f.name, new Uint8Array(await f.arrayBuffer()))
      set({ background: { kind: 'image', file: name, dim: bg?.kind === 'image' ? bg.dim : 0.35 } })
    } catch (error) {
      toast((error as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    }
  }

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
            <span className="theme-thumb">+</span>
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
        <div className="segmented">
          {(['default', 'colour', 'gradient', 'image'] as BackgroundKind[]).map((k) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => chooseKind(k)}>
              {k === 'default' ? 'Default' : k === 'colour' ? 'Colour' : k === 'gradient' ? 'Gradient' : 'Image…'}
            </button>
          ))}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
          hidden
          onChange={(e) => {
            void pickImage(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {bg?.kind === 'colour' && (
          <div className="setting-row">
            {SWATCHES.map((c) => (
              <button key={c} className={`swatch ${bg.colour === c ? 'on' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => set({ background: { kind: 'colour', colour: c } })} />
            ))}
            <input type="color" value={bg.colour} onChange={(e) => set({ background: { kind: 'colour', colour: e.target.value } }, 'bg')} aria-label="Custom colour" />
          </div>
        )}
        {bg?.kind === 'gradient' && (
          <div className="setting-row">
            {GRADIENTS.map(([from, to]) => (
              <button
                key={from + to}
                className={`swatch ${bg.from === from && bg.to === to ? 'on' : ''}`}
                style={{ background: `linear-gradient(180deg, ${from}, ${to})` }}
                aria-label="Gradient preset"
                onClick={() => set({ background: { kind: 'gradient', from, to } })}
              />
            ))}
            <label className="inline-field">
              <span>Top</span>
              <input type="color" value={bg.from} onChange={(e) => set({ background: { ...bg, from: e.target.value } }, 'bg')} />
            </label>
            <label className="inline-field">
              <span>Bottom</span>
              <input type="color" value={bg.to} onChange={(e) => set({ background: { ...bg, to: e.target.value } }, 'bg')} />
            </label>
          </div>
        )}
        {bg?.kind === 'image' && (
          <div className="setting-row">
            <button className="secondary" onClick={() => file.current?.click()}>
              Choose another image…
            </button>
            <label className="inline-field grow">
              <span>Darken</span>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={bg.dim}
                onChange={(e) => set({ background: { ...bg, dim: Number(e.target.value) } }, 'dim')}
              />
              <span className="muted">{Math.round(bg.dim * 100)}%</span>
            </label>
          </div>
        )}
        {kind === 'image' && !bg && <p className="hint">Choose a picture. It is copied into the library, so the original file can be moved.</p>}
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
