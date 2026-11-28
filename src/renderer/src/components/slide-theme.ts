/** The built-in audience theme. Phase 2 makes themes editable and stored in the library. */
export const defaultTheme = {
  background: 'radial-gradient(120% 90% at 50% 38%, #1d2a3a 0%, #0e1420 55%, #06080c 100%)',
  textColour: '#ffffff',
  fontFamily: "'Noto Sans Variable', 'Segoe UI', sans-serif",
  fontWeight: 600,
  /** Largest size, in px on a 1920x1080 canvas. Text shrinks to fit. */
  maxFontSize: 92,
  minFontSize: 40,
  lineHeight: 1.28,
  footerColour: 'rgba(255, 255, 255, 0.55)',
  logoText: 'Welcome'
}

export type SlideTheme = typeof defaultTheme

/** Every surface renders on this canvas and is scaled to fit, so preview matches output. */
export const CANVAS = { width: 1920, height: 1080 }
