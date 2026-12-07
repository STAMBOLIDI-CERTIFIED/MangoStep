import { addDays, eachDayOfInterval, isSameDay, startOfDay } from 'date-fns'
import { CalendarDays, MapPin } from 'lucide-react'
import type { CalendarEvent } from '@shared/types'
import { formatDay, plural } from '@/lib/utils'
import { eventColor } from '@/lib/calendar'

const rangeLabel = (event: CalendarEvent): string => {
  if (event.all_day) return 'Весь день'
  const start = new Date(event.starts_at)
  const end = new Date(event.ends_at)
  const startLabel = start.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  const endLabel = end.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  return `${startLabel} – ${endLabel}`
}

export const AgendaView = ({
  from,
  to,
  events,
  onOpen,
}: {
  from: Date
  to: Date
  events: CalendarEvent[]
  onOpen: (event: CalendarEvent) => void
}): React.JSX.Element => {
  const days = eachDayOfInterval({ start: startOfDay(from), end: addDays(startOfDay(to), -1) })
  const groups = days
    .map((day) => ({
      day,
      items: events
        .filter((event) => isSameDay(new Date(event.starts_at), day))
        .sort((a, b) => {
          if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
          return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
        }),
    }))
    .filter((group) => group.items.length > 0)

  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-16 text-center">
        <span className="flex size-11 items-center justify-center rounded-lg border border-border text-muted-foreground">
          <CalendarDays className="size-5" />
        </span>
        <p className="mt-4 text-sm font-medium">Нет событий в этом периоде</p>
        <p className="mt-1 max-w-sm text-xs text-muted-foreground">
          Подключите Google Календарь по iCal-ссылке или создайте событие кнопкой «Событие».
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <section
          key={group.day.toISOString()}
          className="overflow-hidden rounded-lg border border-border bg-card"
        >
          <div className="flex items-center justify-between border-b border-border/60 bg-surface/30 px-4 py-2">
            <span className="text-xs font-medium first-letter:uppercase">{formatDay(group.day)}</span>
            <span className="text-[11px] text-muted-foreground">{group.items.length} {plural(group.items.length, 'событие', 'события', 'событий')}</span>
          </div>
          <div className="divide-y divide-border/50">
            {group.items.map((event) => {
              const color = eventColor(event)
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onOpen(event)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[rgb(var(--tint-rgb)_/_0.03)]"
                >
                  <span className="w-24 shrink-0 text-[11px] tabular text-muted-foreground">
                    {rangeLabel(event)}
                  </span>
                  <span className="h-8 w-0.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{event.title}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        {event.calendar_name}
                      </span>
                      {event.location && (
                        <span className="flex min-w-0 items-center gap-1">
                          <MapPin className="size-3 shrink-0" />
                          <span className="truncate">{event.location}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
