import { useEffect } from 'react'
import { useMenu } from './components/ContextMenu'
import { toast } from './components/Dialogs'
import { useEditor } from './editorStore'
import { useService } from './serviceStore'
import { useSlides } from './slides/slidesStore'
import { useApp } from './store'
import { undoScopeFor } from './undoScope'

const useMenuOpen = (): boolean => useMenu.getState().open !== null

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
      if (useMenuOpen()) return
      // F1 to F4 clear the screens from anywhere, even while typing, as in other presentation programs.
      if (['F1', 'F2', 'F3', 'F4'].includes(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !document.querySelector('.modal-backdrop')) {
        if (e.key === 'F1') app.clearAll()
        else if (e.key === 'F2') app.toggle('textCleared')
        else if (e.key === 'F3') app.toggle('backgroundCleared')
        else app.toggle('logo')
        e.preventDefault()
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !isTyping(e.target)) {
        const key = e.key.toLowerCase()
        const editorOpen = app.mode === 'songs' && !!useEditor.getState().draft
        if ((key === 'z' || key === 'y') && undoScopeFor(e.target, editorOpen) === 'editor') return
        if (key === 'z' && !e.shiftKey) useService.getState().undo()
        else if (key === 'y' || (key === 'z' && e.shiftKey)) useService.getState().redo()
        else if (key === 'n' && app.mode === 'slides') void useSlides.getState().newDeck()
        else if (key === 'i' && app.mode === 'slides') void useSlides.getState().importFiles()
        else if (key === 'n') app.openEditor(null, 'lyrics')
        else if (key === 'i') app.openImport()
        else if (key === 'arrowdown' && app.mode === 'present') void useService.getState().showNeighbour(1)
        else if (key === 'arrowup' && app.mode === 'present') void useService.getState().showNeighbour(-1)
        else if (key === 's' && app.mode !== 'songs') {
          // The service saves itself; Ctrl+S just makes sure, out of habit.
          void useService.getState().flush().then(() => toast('Service saved'))
        } else return
        e.preventDefault()
        return
      }
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      // Stepping through slides only in Present and Bible, so arrow keys stay free in the editor.
      const presenting = app.mode === 'present' || app.mode === 'bible'
      if (!presenting && ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'ArrowLeft', 'ArrowUp', 'PageUp', 'Enter'].includes(e.key)) return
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
