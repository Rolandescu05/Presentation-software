/**
 * Ctrl+Z and Ctrl+Y go to either the song editor or the service, since both
 * can be on screen in Songs. Focus decides first (a click in the service panel
 * means the service); otherwise whichever was changed last.
 */
export type UndoScope = 'editor' | 'service'

let last: UndoScope = 'service'

export function markUndoScope(scope: UndoScope): void {
  last = scope
}

export function undoScopeFor(target: EventTarget | null, editorOpen: boolean): UndoScope {
  if (!editorOpen) return 'service'
  const el = target instanceof Element ? target : null
  if (el?.closest('.service-panel')) return 'service'
  if (el?.closest('.editor, .song-preview')) return 'editor'
  return last
}
