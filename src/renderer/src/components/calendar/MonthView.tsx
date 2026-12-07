import { addDays, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns'
import type { CalendarEvent } from '@shared/types'
import { cn } from '@/lib/utils'
import { eventColor, eventOccursOnDay, weekdayLabels } from '@/lib/calendar'

const timeLabel = (event: CalendarEvent): string =>
  event.all_day
    ? ''
    : new Date(event.starts_at).toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
      })

export const MonthView = ({
  cursor,
  weekStartsOn,
  events,
  onOpen,
  onOpenDay,
}: {
  cursor: Date
  weekStartsOn: 0 | 1
  events: CalendarEvent[]
  onOpen: (event: CalendarEvent) => void
  onOpenDay: (day: Date) => void
}): React.JSX.Element => {
  const gridStart = startOfWeek(startOfMonth(cursor), { weekStartsOn })
  const days = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index))
  const labels = weekdayLabels(weekStartsOn)

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="grid grid-cols-7 border-b border-border/70 bg-surface/40">
        {labels.map((label) => (
          <div
            key={label}
            className="px-2 py-2 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
          >
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, index) => {
          const inMonth = isSameMonth(day, cursor)
          const today = isToday(day)
          const dayEvents = events
            .filter((event) => eventOccursOnDay(event, day))
            .sort((a, b) => {
              if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
              return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
            })
          const visible = dayEvents.slice(0, 3)
          const overflow = dayEvents.length - visible.length
          const isLastColumn = index % 7 === 6
          const isLastRow = index >= 35

          return (
            <div
              key={day.toISOString()}
              onClick={() => onOpenDay(day)}
              className={cn(
                'group relative min-h-[104px] cursor-pointer border-b border-r border-border/50 p-1.5 transition-colors hover:bg-[rgb(var(--tint-rgb)_/_0.025)]',
                isLastColumn && 'border-r-0',
                isLastRow && 'border-b-0',
                !inMonth && 'bg-[rgb(var(--scrim-rgb)_/_0.10)]',
              )}
            >
              <div className="mb-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpenDay(day)
                  }}
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-xs tabular transition-colors',
                    today
                      ? 'bg-primary font-semibold text-primary-foreground'
                      : inMonth
                        ? 'text-foreground hover:bg-[rgb(var(--tint-rgb)_/_0.1)]'
                        : 'text-muted-foreground/40 hover:bg-[rgb(var(--tint-rgb)_/_0.05)]',
                  )}
                >
                  {day.getDate()}
                </button>
                <span className="text-[10px] text-muted-foreground/0 transition-colors group-hover:text-muted-foreground/50">
                  день →
                </span>
              </div>

              <div className="space-y-1">
                {visible.map((event) => {
                  const color = eventColor(event)
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={(clickEvent) => {
                        clickEvent.stopPropagation()
                        onOpen(event)
                      }}
                      className={cn(
                        'flex w-full items-center gap-1.5 overflow-hidden rounded-md border-l-2 px-1.5 py-0.5 text-left text-[11px] leading-tight transition-opacity hover:opacity-80',
                        event.all_day ? 'font-medium' : '',
                        !inMonth && 'opacity-50',
                      )}
                      style={{ backgroundColor: `${color}22`, borderColor: color }}
                      title={event.title}
                    >
                      {!event.all_day && (
                        <span className="shrink-0 tabular text-muted-foreground">
                          {timeLabel(event)}
                        </span>
                      )}
                      <span className="truncate">{event.title}</span>
                    </button>
                  )
                })}
                {overflow > 0 && (
                  <button
                    type="button"
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation()
                      onOpenDay(day)
                    }}
                    className="w-full rounded-md px-1.5 py-0.5 text-left text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    ещё {overflow}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
