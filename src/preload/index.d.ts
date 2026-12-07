import type { TimetrackApi } from '../shared/types'

declare global {
  interface Window {
    timetrack: TimetrackApi
  }
}

export {}
