import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export const StatCard = ({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: string
  value: string
  hint?: string
  icon?: ReactNode
  className?: string
}): React.JSX.Element => (
  <Card className={cn('p-3.5', className)}>
    <div className="flex items-center justify-between text-muted-foreground">
      <span className="text-[10px] font-semibold uppercase tracking-[0.08em]">{label}</span>
      {icon && <span className="[&>svg]:size-3.5">{icon}</span>}
    </div>
    <div className="mt-2 text-xl font-semibold tabular leading-none">{value}</div>
    {hint && <div className="mt-1.5 text-[11px] text-muted-foreground">{hint}</div>}
  </Card>
)
