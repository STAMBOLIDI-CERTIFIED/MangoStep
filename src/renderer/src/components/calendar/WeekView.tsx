import { useEffect, useRef, useState } from 'react'
import { addDays, addMinutes, isSameDay, isToday, startOfDay, startOfWeek } from 'date-fns'
import type { CalendarEvent, TimeEntry } from '@shared/types'
import { useNow } from '@/lib/useNow'
import { cn, formatDuration } from '@/lib/utils'
import {
  eventColor,
  eventOccursOnDay,
  isTaskDeadline,
  layoutDayEvents,
  minutesFromMidnight,
  weekdayLabels,
} from '@/lib/calendar'

const HOUR_HEIGHT = 48
const SNAP_MINUTES = 15

const timeLabel = (event: CalendarEvent): string =>
  new Date(event.starts_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

const clock = (minutes: number): string => {
  const hour = Math.floor(minutes / 60) % 24
  const minute = Math.round(minutes % 60)
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

const entryOccursOnDay = (entry: TimeEntry, day: Date): boolean => {
  const dayStart = startOfDay(day).getTime()
  const dayEnd = addDays(startOfDay(day), 1).getTime()
  return (
    new Date(entry.started_at).getTime() < dayEnd && new Date(entry.ended_at).getTime() > dayStart
  )
}

interface Draft {
  dayKey: string
  startMin: number
  endMin: number
}

export const WeekView = ({
  cursor,
  weekStartsOn,
  events,
  timeEntries,
  dayCount = 7,
  onCreate,
  onOpen,
  onReschedule,
}: {
  cursor: Date
  weekStartsOn: 0 | 1
  events: CalendarEvent[]
  timeEntries: TimeEntry[]
  dayCount?: number
  onCreate: (start: Date, end: Date) => void
  onOpen: (event: CalendarEvent) => void
  onReschedule?: (event: CalendarEvent, start: Date, end: Date) => void
}): React.JSX.Element => {
  const gridStart =
    dayCount === 1 ? startOfDay(cursor) : startOfWeek(cursor, { weekStartsOn })
  const days = Array.from({ length: dayCount }, (_, index) => addDays(gridStart, index))
  const labels = weekdayLabels(weekStartsOn)
  const scrollRef = useRef<HTMLDivElement>(null)
  const suppressClick = useRef<string | null>(null)
  const now = useNow(60_000)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [moving, setMoving] = useState<{ id: string; deltaMin: number } | null>(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 7 * HOUR_HEIGHT
  }, [])

  const gridStyle = { gridTemplateColumns: `52px repeat(${dayCount}, minmax(0, 1fr))` }

  const allDayEvents = events.filter(
    (event) => event.all_day && days.some((day) => eventOccursOnDay(event, day)),
  )
  const timedEvents = events.filter((event) => !event.all_day)
  const hasAllDay = allDayEvents.length > 0

  const dayLabel = (day: Date, index: number): string => {
    if (dayCount !== 1) return labels[index]
    const short = day.toLocaleDateString('ru-RU', { weekday: 'short' })
    return short.charAt(0).toUpperCase() + short.slice(1)
  }

  const beginDraft = (day: Date, nativeEvent: React.MouseEvent<HTMLDivElement>): void => {
    if (nativeEvent.button !== 0) return
    if ((nativeEvent.target as HTMLElement).closest('button')) return
    nativeEvent.preventDefault()
    const rect = nativeEvent.currentTarget.getBoundingClientRect()
    const minuteAt = (clientY: number): number => {
      const offset = clientY - rect.top
      const raw = Math.round((offset / HOUR_HEIGHT) * 60 / SNAP_MINUTES) * SNAP_MINUTES
      return Math.max(0, Math.min(1440, raw))
    }
    const startMin = Math.min(1440 - SNAP_MINUTES, minuteAt(nativeEvent.clientY))
    const dayKey = day.toISOString()
    setDraft({ dayKey, startMin, endMin: Math.min(1440, startMin + 60) })

    const move = (event: MouseEvent): void => {
      const endMin = Math.max(startMin + SNAP_MINUTES, Math.min(1440, minuteAt(event.clientY)))
      setDraft({ dayKey, startMin, endMin })
    }
    const up = (event: MouseEvent): void => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      const endMin = Math.max(startMin + SNAP_MINUTES, Math.min(1440, minuteAt(event.clientY)))
      setDraft(null)
      const start = addMinutes(startOfDay(day), startMin)
      const end = addMinutes(startOfDay(day), endMin)
      onCreate(start, end)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  const beginMove = (
    item: CalendarEvent,
    nativeEvent: React.MouseEvent<HTMLButtonElement>,
  ): void => {
    if (
      !onReschedule ||
      item.calendar_kind !== 'local' ||
      isTaskDeadline(item) ||
      nativeEvent.button !== 0
    )
      return
    const start = new Date(item.starts_at)
    const end = new Date(item.ends_at)
    if (!isSameDay(start, end)) return
    const dayStart = startOfDay(start)
    const dayEnd = addDays(dayStart, 1)
    const minDelta = Math.round((dayStart.getTime() - start.getTime()) / 60_000)
    const maxDelta = Math.round((dayEnd.getTime() - end.getTime()) / 60_000)
    const startY = nativeEvent.clientY
    let moved = false

    const deltaAt = (clientY: number): number => {
      const raw = Math.round(((clientY - startY) / HOUR_HEIGHT) * 60 / SNAP_MINUTES) * SNAP_MINUTES
      return Math.max(minDelta, Math.min(maxDelta, raw))
    }

    const move = (event: MouseEvent): void => {
      if (Math.abs(event.clientY - startY) > 4) moved = true
      setMoving({ id: item.id, deltaMin: deltaAt(event.clientY) })
    }
    const up = (event: MouseEvent): void => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      const delta = deltaAt(event.clientY)
      setMoving(null)
      if (!moved || delta === 0) return
      suppressClick.current = item.id
      window.setTimeout(() => {
        if (suppressClick.current === item.id) suppressClick.current = null
      }, 400)
      onReschedule(item, addMinutes(start, delta), addMinutes(end, delta))
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  return (
    <div
      data-calendar-view={dayCount === 1 ? 'day' : 'week'}
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div
        className="grid border-b border-border/70 bg-surface/40"
        style={gridStyle}
      >
        <div />
        {days.map((day, index) => (
          <div key={day.toISOString()} className="px-1 py-2 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {dayLabel(day, index)}
            </div>
            <div
              className={cn(
                'mx-auto mt-0.5 flex size-6 items-center justify-center rounded-full text-xs tabular',
                isToday(day)
                  ? 'bg-primary font-semibold text-primary-foreground'
                  : 'text-foreground',
              )}
            >
              {day.getDate()}
            </div>
            {dayCount === 1 && (
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {day.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}
              </div>
            )}
          </div>
        ))}
      </div>

      {hasAllDay && (
        <div className="grid border-b border-border/70" style={gridStyle}>
          <div className="flex items-start justify-end py-1 pr-2 text-[10px] text-muted-foreground">
            весь
          </div>
          {days.map((day) => {
            const dayAllDay = allDayEvents.filter((event) => eventOccursOnDay(event, day))
            return (
              <div
                key={day.toISOString()}
                className="min-h-[26px] space-y-1 border-l border-border/40 p-1"
              >
                {dayAllDay.map((event) => {
                  const color = eventColor(event)
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => onOpen(event)}
                      className="block w-full overflow-hidden rounded-md border-l-2 px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight"
                      style={{ backgroundColor: `${color}22`, borderColor: color }}
                      title={event.title}
                    >
                      <span className="truncate">{event.title}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      <div
        ref={scrollRef}
        className={cn('overflow-y-auto', dayCount === 1 ? 'max-h-[min(70vh,780px)]' : 'max-h-[min(62vh,720px)]')}
      >
        <div className="grid" style={gridStyle}>
          <div className="relative" style={{ height: 24 * HOUR_HEIGHT }}>
            {Array.from({ length: 24 }, (_, hour) => (
              <div
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[10px] tabular text-muted-foreground"
                style={{ top: hour * HOUR_HEIGHT }}
              >
                {hour > 0 ? `${String(hour).padStart(2, '0')}:00` : ''}
              </div>
            ))}
          </div>

          {days.map((day) => {
            const positioned = layoutDayEvents(timedEvents, day)
            const dayEntries = timeEntries.filter((entry) => entryOccursOnDay(entry, day))
            const today = isToday(day)
            const nowTop = today ? (minutesFromMidnight(new Date(now)) / 60) * HOUR_HEIGHT : null
            const dayKey = day.toISOString()

            return (
              <div
                key={dayKey}
                data-day-column={dayKey}
                className={cn(
                  'relative select-none border-l border-border/40',
                  today && 'bg-[rgb(var(--tint-rgb)_/_0.015)]',
                )}
                style={{
                  height: 24 * HOUR_HEIGHT,
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, hsl(var(--border) / 0.55) 0 1px, transparent 1px 48px)',
                }}
                onMouseDown={(event) => beginDraft(day, event)}
              >
                {dayEntries.map((entry) => {
                  const start = new Date(entry.started_at)
                  const end = new Date(entry.ended_at)
                  const dayStartObj = startOfDay(day)
                  const dayEndObj = addDays(dayStartObj, 1)
                  const visibleStart = start < dayStartObj ? dayStartObj : start
                  const visibleEnd = end > dayEndObj ? dayEndObj : end
                  const top = minutesFromMidnight(visibleStart)
                  const bottom = Math.max(top + 10, minutesFromMidnight(visibleEnd))
                  return (
                    <div
                      key={entry.id}
                      className="pointer-events-none absolute inset-x-0.5 overflow-hidden rounded-md border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-1"
                      style={{
                        top: (top / 60) * HOUR_HEIGHT,
                        height: ((bottom - top) / 60) * HOUR_HEIGHT,
                      }}
                      title={`Учтено: ${entry.task_title ?? entry.description ?? 'время'}`}
                    >
                      <div className="truncate text-[9px] font-medium leading-tight text-emerald-700/80 dark:text-emerald-300/80">
                        {entry.task_title ?? entry.description ?? 'Учтённое время'}
                      </div>
                      {bottom - top >= 30 && (
                        <div className="truncate text-[9px] leading-tight text-emerald-700/60 dark:text-emerald-300/60">
                          {formatDuration(
                            Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000)),
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}

                {positioned.map((item) => {
                  const color = eventColor(item.event)
                  const dragDelta = moving?.id === item.event.id ? moving.deltaMin : 0
                  const draggable =
                    Boolean(onReschedule) &&
                      item.event.calendar_kind === 'local' &&
                      !isTaskDeadline(item.event)
                  return (
                    <button
                      key={item.event.id}
                      type="button"
                      onMouseDown={(event) => beginMove(item.event, event)}
                      onClick={(event) => {
                        event.stopPropagation()
                        if (suppressClick.current === item.event.id) {
                          suppressClick.current = null
                          return
                        }
                        onOpen(item.event)
                      }}
                      className={cn(
                        'absolute overflow-hidden rounded-md border-l-2 px-1.5 py-1 text-left text-[11px] leading-tight transition-[opacity,box-shadow] hover:opacity-85',
                        draggable && 'cursor-grab active:cursor-grabbing',
                        dragDelta !== 0 && 'z-20 opacity-90 shadow-lg',
                      )}
                      style={{
                        top: (item.top / 60) * HOUR_HEIGHT + 1,
                        height: Math.max(16, (item.height / 60) * HOUR_HEIGHT - 2),
                        left: `calc(${(item.column / item.columns) * 100}% + 2px)`,
                        width: `calc(${(1 / item.columns) * 100}% - 4px)`,
                        backgroundColor: `${color}26`,
                        borderColor: color,
                        transform:
                          dragDelta !== 0
                            ? `translateY(${(dragDelta / 60) * HOUR_HEIGHT}px)`
                            : undefined,
                      }}
                      title={item.event.title}
                    >
                      <div className="truncate font-medium">{item.event.title}</div>
                      {item.height >= 30 && (
                        <div className="truncate text-muted-foreground">
                          {item.continuesBefore ? '…' : timeLabel(item.event)}
                        </div>
                      )}
                    </button>
                  )
                })}

                {draft?.dayKey === dayKey && (
                  <div
                    className="pointer-events-none absolute inset-x-1 z-20 overflow-hidden rounded-md border border-primary/60 bg-primary/20 px-1.5 py-1 text-[10px] font-medium text-primary"
                    style={{
                      top: (draft.startMin / 60) * HOUR_HEIGHT,
                      height: Math.max(
                        14,
                        ((draft.endMin - draft.startMin) / 60) * HOUR_HEIGHT,
                      ),
                    }}
                  >
                    {clock(draft.startMin)} – {clock(draft.endMin)}
                  </div>
                )}

                {nowTop !== null && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-10"
                    style={{ top: nowTop }}
                  >
                    <div className="relative h-px bg-rose-400">
                      <span className="absolute -left-1 -top-1 size-2 rounded-full bg-rose-400" />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
