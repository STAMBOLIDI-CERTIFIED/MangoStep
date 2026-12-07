import type { Task } from '@shared/types'
import { cn, formatDuration, formatEstimate } from '@/lib/utils'

export const TaskProgress = ({
  task,
  className,
}: {
  task: Task
  className?: string
}): React.JSX.Element | null => {
  const estimate = task.estimate_minutes ?? 0
  const tracked = task.tracked_seconds
  if (estimate <= 0 && tracked <= 0) return null
  const ratio = estimate > 0 ? tracked / (estimate * 60) : 0
  return (
    <div className={cn('space-y-1', className)}>
      <div className="h-1.5 overflow-hidden rounded-full bg-[rgb(var(--tint-rgb)_/_0.07)]">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300',
            ratio >= 1 ? 'bg-success' : 'bg-primary',
          )}
          style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
        />
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px] tabular text-muted-foreground">
        <span>{formatDuration(tracked)}</span>
        <span>{estimate > 0 ? `из ${formatEstimate(estimate)}` : 'без оценки'}</span>
      </div>
    </div>
  )
}
