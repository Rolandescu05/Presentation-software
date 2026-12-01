import { useContext, useEffect, useState, type ReactNode } from 'react'
import { stripChords } from '@shared/chordpro'
import { backgroundKey, formatDuration } from '@shared/look'
import { mediaUrl } from '@shared/slides'
import type { Countdown, LiveState, Slide, SongBackground } from '@shared/types'
import { BackgroundView, Crossfade, LookContext } from './Background'
import { CanvasElements } from './CanvasSlide'
import { ScriptureSlide } from './ScriptureSlide'
import { defaultTheme, type SlideTheme } from './slide-theme'
import { useFitText } from './useFitText'

interface SlideTextProps {
  slide: Slide
  theme: SlideTheme
}

/** The theme with a song's own text look (font size, colour) laid over it. Backgrounds are drawn by BackgroundView. */
export function themeFor(slide: Slide | null, theme: SlideTheme): SlideTheme {
  const style = slide?.style
  if (!style) return theme
  return {
    ...theme,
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

/** The words of one slide (song lines or Bible verses), without a background. */
function SlideContent({ slide, theme }: { slide: Slide; theme: SlideTheme }): ReactNode {
  const look = useContext(LookContext)
  if (slide.canvas) return <CanvasElements elements={slide.canvas.elements} />
  if (slide.scripture) return <ScriptureSlide content={slide.scripture} slideId={slide.id} theme={theme} referencePosition={look.scriptureReference} />
  return <SlideText slide={slide} theme={theme} />
}

/** One slide as the audience sees it, on the 1920x1080 canvas: lyrics only, chords always stripped. */
interface AudienceSlideProps {
  slide: Slide | null
  theme?: SlideTheme
  /** Off when the background is drawn by its own layer underneath. */
  background?: boolean
  /** Background used when the slide has none of its own, e.g. the one picked in Present. */
  fallbackBackground?: SongBackground | null
}

export function AudienceSlide({ slide, theme: base = defaultTheme, background = true, fallbackBackground = null }: AudienceSlideProps): ReactNode {
  const theme = themeFor(slide, base)
  return (
    <div className="aud">
      {background && <BackgroundView bg={slide?.style?.background ?? fallbackBackground} fallback={theme.background} still />}
      {slide && <SlideContent slide={slide} theme={theme} />}
    </div>
  )
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    // Four ticks a second keeps the seconds turning over on time.
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [active])
  return now
}

function CountdownView({ countdown, theme }: { countdown: Countdown; theme: SlideTheme }): ReactNode {
  const now = useNow(true)
  const left = Math.max(0, countdown.endsAt - now)
  // Round up, so it shows 0:01 for the last second and 0:00 only at the end.
  return (
    <div className="aud-countdown" style={{ color: theme.textColour, fontFamily: theme.fontFamily }}>
      {countdown.title && <div className="aud-countdown-title">{countdown.title}</div>}
      <div className="aud-countdown-time">{formatDuration(Math.ceil(left / 1000) * 1000)}</div>
    </div>
  )
}

/** The background that is on screen for this live state. */
export function liveBackground(live: LiveState): SongBackground | null {
  if (live.backgroundCleared) return { kind: 'colour', colour: '#000000' }
  return live.slide?.style?.background ?? live.background
}

/**
 * The full audience output: background, text, countdown, logo and black layers, driven by live state.
 * `still` shows videos as still frames (for small previews that should not play video).
 */
export function AudienceScreen({ live, theme: base = defaultTheme, still = false }: { live: LiveState; theme?: SlideTheme; still?: boolean }): ReactNode {
  const look = live.look
  const slide = live.textCleared ? null : live.slide
  const theme = themeFor(live.slide, base)
  const bg = liveBackground(live)
  const logo = look.logo
  const logoBg = logo.background
  const textKey = live.countdown ? `countdown:${live.countdown.endsAt}` : (slide?.id ?? 'empty')

  return (
    <LookContext.Provider value={look}>
      <div className="aud-screen">
        <Crossfade itemKey={backgroundKey(bg)} ms={look.backgroundFadeMs}>
          <BackgroundView bg={bg} fallback={base.background} still={still} />
        </Crossfade>
        <Crossfade itemKey={textKey} ms={look.textFadeMs}>
          {live.countdown ? <CountdownView countdown={live.countdown} theme={theme} /> : slide ? <SlideContent slide={slide} theme={theme} /> : null}
        </Crossfade>
        <div className={`aud-layer aud-logo ${live.logo ? 'on' : ''}`} style={{ transitionDuration: `${look.textFadeMs}ms` }}>
          <BackgroundView bg={logoBg} fallback={base.background} still={still || !live.logo} />
          <div className="aud-logo-body">
            {logo.image && <img className="aud-logo-image" src={mediaUrl(logo.image)} alt="" />}
            {logo.text && <div className="aud-logo-text">{logo.text}</div>}
            {logo.subtitle && <div className="aud-logo-sub">{logo.subtitle}</div>}
          </div>
        </div>
        <div className={`aud-layer aud-black ${live.black ? 'on' : ''}`} />
      </div>
    </LookContext.Provider>
  )
}
