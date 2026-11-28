import type { ReactNode } from 'react'
import { stripChords } from '@shared/chordpro'
import type { LiveState, Slide } from '@shared/types'
import { ScriptureSlide } from './ScriptureSlide'
import { defaultTheme, type SlideTheme } from './slide-theme'
import { useFitText } from './useFitText'

interface SlideTextProps {
  slide: Slide
  theme: SlideTheme
}

/** The theme with a song's own look (font size, colour, background) laid over it. */
export function themeFor(slide: Slide | null, theme: SlideTheme): SlideTheme {
  const style = slide?.style
  if (!style) return theme
  return {
    ...theme,
    background: style.background ?? theme.background,
    textColour: style.textColour ?? theme.textColour,
    maxFontSize: style.fontSize ?? theme.maxFontSize,
    minFontSize: style.fontSize ? Math.min(theme.minFontSize, Math.round(style.fontSize * 0.6)) : theme.minFontSize
  }
}

function SlideText({ slide, theme }: SlideTextProps): ReactNode {
  // Chord-only lines (an intro) have no words for the audience.
  const lines = slide.lines.map(stripChords).filter((line) => line !== '')
  const upper = slide.style?.uppercase ?? false
  const { ref } = useFitText<HTMLDivElement>(
    slide.id + lines.join('\n') + (upper ? ':upper' : ''),
    theme.maxFontSize,
    theme.minFontSize
  )
  return (
    <div
      ref={ref}
      className="aud-text"
      style={{
        color: theme.textColour,
        fontFamily: theme.fontFamily,
        fontWeight: theme.fontWeight,
        lineHeight: theme.lineHeight,
        textTransform: upper ? 'uppercase' : undefined
      }}
    >
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  )
}

/** One slide as the audience sees it, on the 1920x1080 canvas: lyrics only, chords always stripped. */
interface AudienceSlideProps {
  slide: Slide | null
  theme?: SlideTheme
  /** Off when the background is drawn by its own layer underneath. */
  background?: boolean
}

export function AudienceSlide({ slide, theme: base = defaultTheme, background = true }: AudienceSlideProps): ReactNode {
  const theme = themeFor(slide, base)
  return (
    <div className="aud" style={background ? { background: theme.background } : undefined}>
      {slide?.scripture && <ScriptureSlide content={slide.scripture} slideId={slide.id} theme={theme} />}
      {slide && !slide.scripture && <SlideText slide={slide} theme={theme} />}
    </div>
  )
}

/** The full audience output: background, text, logo and black layers, driven by live state. */
export function AudienceScreen({ live, theme: base = defaultTheme }: { live: LiveState; theme?: SlideTheme }): ReactNode {
  const slide = live.textCleared ? null : live.slide
  // Clearing the text keeps the song's own background.
  const theme = themeFor(live.slide, base)
  return (
    <div className="aud-screen">
      <div className="aud-bg" style={{ background: theme.background }} />
      <div className="aud-layer" key={slide?.id ?? 'empty'}>
        <AudienceSlide slide={slide} theme={theme} background={false} />
      </div>
      {live.logo && (
        <div className="aud-layer aud-logo" style={{ background: base.background }}>
          <div className="aud-logo-text">{theme.logoText}</div>
        </div>
      )}
      <div className={`aud-layer aud-black ${live.black ? 'on' : ''}`} />
    </div>
  )
}
