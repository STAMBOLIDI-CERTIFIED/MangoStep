import type { TimeEntry, TimerStateView } from '@shared/types'
import * as repo from '../db/repositories'
import { emitTimerChanged } from '../events'

let cached: TimerStateView | null = null

const remember = (state: TimerStateView): TimerStateView => {
  cached = state
  emitTimerChanged()
  return state
}

export const timerService = {
  getCached: (): TimerStateView | null => cached,

  refresh: async (): Promise<TimerStateView> => {
    cached = await repo.getTimerState()
    return cached
  },

  get: async (): Promise<TimerStateView> => repo.getTimerState(),

  start: async (taskId: string, description?: string): Promise<TimerStateView> =>
    remember(await repo.startTimer(taskId, description)),

  pause: async (): Promise<TimerStateView> => remember(await repo.pauseTimer()),

  resume: async (): Promise<TimerStateView> => remember(await repo.resumeTimer()),

  stop: async (): Promise<TimeEntry | null> => {
    const entry = await repo.stopTimer()
    cached = await repo.getTimerState()
    emitTimerChanged()
    return entry
  },

  toggle: async (): Promise<TimerStateView | TimeEntry | null> => {
    const result = await repo.toggleTimer()
    cached = await repo.getTimerState()
    emitTimerChanged()
    return result
  },
}
