import type { ReactNode } from 'react'
import type { ScriptureContent } from '@shared/bible/types'
import type { SlideTheme } from './slide-theme'
import { useFitText } from './useFitText'
import '../styles/scripture.css'

/**
 * Bible verses on the 1920x1080 canvas: one translation centred, or two or
 * three side by side (or stacked) with each translation's reference above its
 * text. Every column shares one font size, so no language looks shouted.
 */
export function ScriptureSlide({ content, slideId, theme }: { content: ScriptureContent; slideId: string; theme: SlideTheme }): ReactNode {
  const { columns } = content
  const layout = columns.length > 1 ? content.layout : 'single'
  const max = layout === 'single' ? 88 : layout === 'columns' ? 76 : 64
  const { ref } = useFitText<HTMLDivElement>(`${slideId}:${layout}:${columns.length}`, max, 24)
  const numbered = (columns[0]?.verses.length ?? 0) > 1

  return (
    <div
      ref={ref}
      className={`scr scr-${layout}`}
      style={{
        color: theme.textColour,
        fontFamily: theme.fontFamily,
        ['--scr-cols' as string]: columns.length
      }}
    >
      {columns.map((col, i) => (
        <div key={i} className="scr-col" lang={col.language || undefined}>
          <div className="scr-ref">
            <span>{col.reference}</span>
            {col.abbrev && <span className="scr-abbrev">{col.abbrev}</span>}
          </div>
          <div className="scr-text">
            {col.verses.map((v) => (
              <span key={`${v.chapter}:${v.verse}`} className="scr-verse">
                {numbered && <sup className="scr-num">{v.verse}</sup>}
                {v.text || '—'}{' '}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
