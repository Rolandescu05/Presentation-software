import { useEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'

interface ConfirmRequest {
  kind: 'confirm'
  title: string
  body?: string
  confirmLabel: string
  /** A third choice, e.g. "Don't save". */
  altLabel?: string
  danger?: boolean
  resolve(answer: 'confirm' | 'alt' | 'cancel'): void
}

interface PromptRequest {
  kind: 'prompt'
  title: string
  label: string
  value: string
  confirmLabel: string
  resolve(value: string | null): void
}

interface DialogState {
  request: ConfirmRequest | PromptRequest | null
  toast: { text: string; id: number } | null
}

const useDialogs = create<DialogState>(() => ({ request: null, toast: null }))

/** Ask a yes/no question in the app's own style. */
export function confirmDialog(options: {
  title: string
  body?: string
  confirmLabel?: string
  altLabel?: string
  danger?: boolean
}): Promise<'confirm' | 'alt' | 'cancel'> {
  return new Promise((resolve) =>
    useDialogs.setState({ request: { kind: 'confirm', confirmLabel: 'OK', ...options, resolve } })
  )
}

export function promptDialog(options: { title: string; label: string; value?: string; confirmLabel?: string }): Promise<string | null> {
  return new Promise((resolve) =>
    useDialogs.setState({ request: { kind: 'prompt', value: '', confirmLabel: 'OK', ...options, resolve } })
  )
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
/** A short note at the bottom of the window, e.g. "Saved". */
export function toast(text: string): void {
  clearTimeout(toastTimer)
  useDialogs.setState({ toast: { text, id: Date.now() } })
  toastTimer = setTimeout(() => useDialogs.setState({ toast: null }), 3200)
}

function PromptBody({ request, done }: { request: PromptRequest; done: () => void }): ReactNode {
  const [value, setValue] = useState(request.value)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.select()
  }, [])
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        done()
        request.resolve(value.trim() || null)
      }}
    >
      <h2>{request.title}</h2>
      <label className="field">
        <span>{request.label}</span>
        <input ref={input} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      </label>
      <div className="dialog-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => {
            done()
            request.resolve(null)
          }}
        >
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!value.trim()}>
          {request.confirmLabel}
        </button>
      </div>
    </form>
  )
}

export function DialogHost(): ReactNode {
  const request = useDialogs((s) => s.request)
  const note = useDialogs((s) => s.toast)
  const done = (): void => useDialogs.setState({ request: null })

  useEffect(() => {
    if (!request) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      done()
      if (request.kind === 'confirm') request.resolve('cancel')
      else request.resolve(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [request])

  return (
    <>
      {request && (
        <div className="modal-backdrop">
          <div className="dialog" role="dialog" aria-modal="true" aria-label={request.title}>
            {request.kind === 'prompt' ? (
              <PromptBody request={request} done={done} />
            ) : (
              <>
                <h2>{request.title}</h2>
                {request.body && <p>{request.body}</p>}
                <div className="dialog-actions">
                  <button
                    className="secondary"
                    onClick={() => {
                      done()
                      request.resolve('cancel')
                    }}
                  >
                    Cancel
                  </button>
                  {request.altLabel && (
                    <button
                      className="secondary"
                      onClick={() => {
                        done()
                        request.resolve('alt')
                      }}
                    >
                      {request.altLabel}
                    </button>
                  )}
                  <button
                    autoFocus
                    className={request.danger ? 'danger-button' : 'primary'}
                    onClick={() => {
                      done()
                      request.resolve('confirm')
                    }}
                  >
                    {request.confirmLabel}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {note && (
        <div className="toast" key={note.id} role="status">
          {note.text}
        </div>
      )}
    </>
  )
}
