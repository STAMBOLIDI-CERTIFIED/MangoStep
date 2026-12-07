import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const Sparkline = ({
  points,
  className,
}: {
  points: number[]
  className?: string
}): React.JSX.Element | null => {
  if (points.length < 2) return null
  const width = 72
  const height = 28
  const max = Math.max(...points)
  const min = Math.min(...points)
  const span = max - min || 1
  const coords = points.map((value, index) => {
    const x = (index / (points.length - 1)) * width
    const y = height - 3 - ((value - min) / span) * (height - 6)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-7 w-[72px] shrink-0 text-success', className)}
      aria-hidden
    >
      <polyline
        points={coords.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export const KpiCard = ({
  label,
  value,
  hint,
  icon,
  points,
  trend,
  className,
}: {
  label: string
  value: string
  hint?: string
  icon?: ReactNode
  points?: number[]
  trend?: { value: string; positive?: boolean }
  className?: string
}): React.JSX.Element => (
  <Card className={cn('p-5', className)}>
    <div className="flex items-center gap-2.5">
      {icon && (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground [&_svg]:size-4">
          {icon}
        </span>
      )}
      <span className="truncate text-[13px] font-medium">{label}</span>
    </div>
    <div className="mt-3.5 border-t border-dashed border-border" />
    <div className="mt-3.5 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="tabular truncate text-[28px] font-semibold leading-none tracking-tight">
          {value}
        </div>
        {hint && <div className="mt-2 truncate text-[11px] text-muted-foreground">{hint}</div>}
        {trend && (
          <div
            className={cn(
              'mt-1.5 text-[11px] font-medium',
              trend.positive === false ? 'text-destructive' : 'text-success',
            )}
          >
            {trend.value}
          </div>
        )}
      </div>
      {points && <Sparkline points={points} />}
    </div>
  </Card>
)
