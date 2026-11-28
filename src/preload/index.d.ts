import type { OperatorApi } from '../shared/ipc'

declare global {
  interface Window {
    api: OperatorApi
  }
}

export {}
