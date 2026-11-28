import { useEffect } from 'react'
import { useApp } from './store'

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** Keyboard control for running a service. Ignored while typing in a field. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const app = useApp.getState()
      if (e.key === 'Escape' && isTyping(e.target)) {
        ;(e.target as HTMLElement).blur()
        return
      }
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
          app.step(1)
          break
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          app.step(-1)
          break
        case 'Enter':
          // Enter on a focused button presses it, except on slide thumbnails.
          if ((e.target as HTMLElement | null)?.matches('button:not(.thumb)')) return
          app.sendPreviewLive()
          break
        case 'Escape':
          if (e.shiftKey) app.clearAll()
          else app.toggle('textCleared')
          break
        case 'b':
        case 'B':
          app.toggle('black')
          break
        case 'l':
        case 'L':
          app.toggle('logo')
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
