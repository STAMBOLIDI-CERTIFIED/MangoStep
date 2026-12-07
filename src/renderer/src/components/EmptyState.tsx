import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const EmptyState = ({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}): React.JSX.Element => (
  <div
    className={cn(
      'flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-12 text-center',
      className,
    )}
  >
    {icon && <div className="mb-3 text-muted-foreground/70">{icon}</div>}
    <h3 className="text-sm font-medium">{title}</h3>
    {description && <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)
