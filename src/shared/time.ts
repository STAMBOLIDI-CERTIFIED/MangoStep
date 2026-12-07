import type { TimerState } from './types'

export const timerElapsedSeconds = (
  state: Pick<TimerState, 'accumulated_seconds' | 'segment_started_at'>,
  now = Date.now(),
): number => {
  const currentSegment = state.segment_started_at
    ? Math.max(0, (now - new Date(state.segment_started_at).getTime()) / 1000)
    : 0
  return Math.floor(state.accumulated_seconds + currentSegment)
}
