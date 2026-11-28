import type { BibleApi } from '../shared/bible/ipc'
import type { OperatorApi } from '../shared/ipc'

declare global {
  interface Window {
    api: OperatorApi
    bible: BibleApi
  }
}

export {}
