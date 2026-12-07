import type { ReactNode } from 'react'

export const PageHeader = ({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}): React.JSX.Element => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
      {description && (
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{description}</p>
      )}
    </div>
    {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </div>
)
