import { emptyLiveState, type LivePatch, type LiveState } from '@shared/types'

type Listener = (state: LiveState) => void

/**
 * The single source of truth for what is on the outputs. The operator sends
 * patches; every window gets the full state after each change.
 */
export class LiveStore {
  private state: LiveState = { ...emptyLiveState }
  private listeners = new Set<Listener>()

  get(): LiveState {
    return this.state
  }

  patch(patch: LivePatch): LiveState {
    this.state = { ...this.state, ...patch, revision: this.state.revision + 1 }
    for (const listener of this.listeners) listener(this.state)
    return this.state
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}
