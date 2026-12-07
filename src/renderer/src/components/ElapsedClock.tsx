import type { TimerStateView } from '@shared/types'
import { timerElapsedSeconds } from '@shared/time'
import { formatClock } from '@/lib/utils'
import { useNow } from '@/lib/useNow'

interface ElapsedClockProps {
  timer: TimerStateView | null
  className?: string
}

export const ElapsedClock = ({ timer, className }: ElapsedClockProps): React.JSX.Element => {
  const running = Boolean(timer?.segment_started_at)
  const now = useNow(1000, running)
  const elapsed = timer ? timerElapsedSeconds(timer, now) : 0
  return <span className={className}>{formatClock(elapsed)}</span>
}
