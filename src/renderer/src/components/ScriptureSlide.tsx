import type { ReactNode } from 'react'
import type { ScriptureColumn, ScriptureContent } from '@shared/bible/types'
import type { SlideTheme } from './slide-theme'
import { useFitText } from './useFitText'
import '../styles/scripture.css'

interface ScriptureSlideProps {
  content: ScriptureContent
  slideId: string
  theme: SlideTheme
  /** Reference above the text, or below it like a caption. */
  referencePosition?: 'top' | 'bottom'
}

function Reference({ col, className = '', style }: { col: ScriptureColumn; className?: string; style?: React.CSSProperties }): ReactNode {
  return (
    <div className={`scr-ref ${className}`} style={style} lang={col.language || undefined}>
      <span>{col.reference}</span>
      {col.abbrev && <span className="scr-abbrev">{col.abbrev}</span>}
    </div>
  )
}

function VerseText({ col, numbered, className = '', style }: { col: ScriptureColumn; numbered: boolean; className?: string; style?: React.CSSProperties }): ReactNode {
  return (
    <div className={`scr-text ${className}`} style={style} lang={col.language || undefined}>
      {col.verses.map((v) => (
        <span key={`${v.chapter}:${v.verse}:${v.part?.index ?? 0}`} className="scr-verse">
          {/* A long verse split over several slides shows its number on the first part only. */}
          {numbered && (v.part?.index ?? 0) === 0 && <sup className="scr-num">{v.verse}</sup>}
          {v.text || (v.part ? '' : '—')}{' '}
        </span>
      ))}
    </div>
  )
}

/**
 * Bible verses on the 1920x1080 canvas: one translation centred, or two or
 * three side by side (or stacked) with each translation's reference above or
 * below its text. Every column shares one font size, so no language looks shouted.
 */
export function ScriptureSlide({ content, slideId, theme, referencePosition = 'top' }: ScriptureSlideProps): ReactNode {
  const { columns } = content
  const layout = columns.length > 1 ? content.layout : 'single'
  const max = layout === 'single' ? 88 : layout === 'columns' ? 76 : 64
  const bottom = referencePosition === 'bottom'
  const { ref } = useFitText<HTMLDivElement>(`${slideId}:${layout}:${columns.length}:${referencePosition}`, max, 24)
  const numbered = (columns[0]?.verses.length ?? 0) > 1

  return (
    <div
      ref={ref}
      className={`scr scr-${layout} ${bottom ? 'scr-ref-bottom' : ''}`}
      style={{
        color: theme.textColour,
        fontFamily: theme.fontFamily,
        ['--scr-cols' as string]: columns.length
      }}
    >
      {layout === 'columns'
        ? // Side by side: references share one row, so they line up even when the texts differ in length.
          columns.map((col, i) => [
            <Reference key={`r${i}`} col={col} className={i > 0 ? 'scr-later' : ''} style={{ gridColumn: i + 1, gridRow: bottom ? 2 : 1 }} />,
            <VerseText key={`t${i}`} col={col} numbered={numbered} className={i > 0 ? 'scr-later' : ''} style={{ gridColumn: i + 1, gridRow: bottom ? 1 : 2 }} />
          ])
        : columns.map((col, i) => (
            <div key={i} className="scr-col">
              {!bottom && <Reference col={col} />}
              <VerseText col={col} numbered={numbered} />
              {bottom && <Reference col={col} />}
            </div>
          ))}
    </div>
  )
}
