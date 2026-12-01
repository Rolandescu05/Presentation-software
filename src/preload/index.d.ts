import type { BibleApi } from '../shared/bible/ipc'
import type { SlidesApi } from '../shared/deck-ipc'
import type { OperatorApi } from '../shared/ipc'

declare global {
  interface Window {
    api: OperatorApi
    bible: BibleApi
    slides: SlidesApi
  }
}

export {}
