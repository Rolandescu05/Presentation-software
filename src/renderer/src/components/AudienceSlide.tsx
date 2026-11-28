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

function SlideText({ slide, theme }: SlideTextProps): ReactNode {
  const lines = slide.lines.map(stripChords)
  const { ref } = useFitText<HTMLDivElement>(slide.id + lines.join('\n'), theme.maxFontSize, theme.minFontSize)
  return (
    <div
      ref={ref}
      className="aud-text"
      style={{
        color: theme.textColour,
        fontFamily: theme.fontFamily,
        fontWeight: theme.fontWeight,
        lineHeight: theme.lineHeight
      }}
    >
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  )
}

/** One slide as the audience sees it, on the 1920x1080 canvas. Chords are always stripped. */
interface AudienceSlideProps {
  slide: Slide | null
  theme?: SlideTheme
  /** Off when the background is drawn by its own layer underneath. */
  background?: boolean
}

export function AudienceSlide({ slide, theme = defaultTheme, background = true }: AudienceSlideProps): ReactNode {
  return (
    <div className="aud" style={background ? { background: theme.background } : undefined}>
      {slide?.scripture && <ScriptureSlide content={slide.scripture} slideId={slide.id} theme={theme} />}
      {slide && !slide.scripture && <SlideText slide={slide} theme={theme} />}
      {slide?.footer && (
        <div className="aud-footer" style={{ color: theme.footerColour }}>
          {slide.footer}
        </div>
      )}
    </div>
  )
}

/** The full audience output: background, text, logo and black layers, driven by live state. */
export function AudienceScreen({ live, theme = defaultTheme }: { live: LiveState; theme?: SlideTheme }): ReactNode {
  const slide = live.textCleared ? null : live.slide
  return (
    <div className="aud-screen">
      <div className="aud-bg" style={{ background: theme.background }} />
      <div className="aud-layer" key={slide?.id ?? 'empty'}>
        <AudienceSlide slide={slide} theme={theme} background={false} />
      </div>
      {live.logo && (
        <div className="aud-layer aud-logo" style={{ background: theme.background }}>
          <div className="aud-logo-text">{theme.logoText}</div>
        </div>
      )}
      <div className={`aud-layer aud-black ${live.black ? 'on' : ''}`} />
    </div>
  )
}
