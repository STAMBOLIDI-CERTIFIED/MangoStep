import { addDays, startOfDay } from 'date-fns'
import type { CalendarEvent } from '@shared/types'

export const TASKS_CALENDAR_ID = '__tasks'
export const TASK_EVENT_PREFIX = 'task:'
export const isTaskDeadline = (event: CalendarEvent): boolean =>
  event.calendar_id === TASKS_CALENDAR_ID

export const eventColor = (event: CalendarEvent): string => event.color ?? event.calendar_color

export const minutesFromMidnight = (date: Date): number => {
  const start = startOfDay(date)
  return Math.max(0, Math.round((date.getTime() - start.getTime()) / 60_000))
}

export const eventOccursOnDay = (event: CalendarEvent, day: Date): boolean => {
  const dayStart = startOfDay(day).getTime()
  const dayEnd = addDays(startOfDay(day), 1).getTime()
  const start = new Date(event.starts_at).getTime()
  const end = new Date(event.ends_at).getTime()
  return start < dayEnd && end > dayStart
}

export interface PositionedEvent {
  event: CalendarEvent
  top: number
  height: number
  column: number
  columns: number
  continuesBefore: boolean
  continuesAfter: boolean
}

export const layoutDayEvents = (events: CalendarEvent[], day: Date): PositionedEvent[] => {
  const dayStart = startOfDay(day)
  const dayEnd = addDays(dayStart, 1)
  const items: PositionedEvent[] = []

  for (const event of events) {
    const start = new Date(event.starts_at)
    const end = new Date(event.ends_at)
    if (start.getTime() >= dayEnd.getTime() || end.getTime() <= dayStart.getTime()) continue
    const visibleStart = start.getTime() < dayStart.getTime() ? dayStart : start
    const visibleEnd = end.getTime() > dayEnd.getTime() ? dayEnd : end
    const top = minutesFromMidnight(visibleStart)
    let bottom = minutesFromMidnight(visibleEnd)
    if (bottom <= top) bottom = Math.min(1440, top + 15)
    items.push({
      event,
      top,
      height: bottom - top,
      column: 0,
      columns: 1,
      continuesBefore: start.getTime() < dayStart.getTime(),
      continuesAfter: end.getTime() > dayEnd.getTime(),
    })
  }

  items.sort((a, b) => a.top - b.top || b.height - a.height)

  const clusters: PositionedEvent[][] = []
  let cluster: PositionedEvent[] = []
  let clusterEnd = -1
  for (const item of items) {
    if (cluster.length === 0 || item.top < clusterEnd) {
      cluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.top + item.height)
    } else {
      clusters.push(cluster)
      cluster = [item]
      clusterEnd = item.top + item.height
    }
  }
  if (cluster.length > 0) clusters.push(cluster)

  for (const group of clusters) {
    const columnEnds: number[] = []
    for (const item of group) {
      let column = columnEnds.findIndex((end) => item.top >= end)
      if (column === -1) {
        column = columnEnds.length
        columnEnds.push(0)
      }
      columnEnds[column] = item.top + item.height
      item.column = column
    }
    for (const item of group) item.columns = columnEnds.length
  }

  return items
}

export const roundUpToStep = (date: Date, stepMinutes: number): Date => {
  const next = new Date(date)
  next.setSeconds(0, 0)
  const minutes = next.getMinutes()
  next.setMinutes(minutes + ((stepMinutes - (minutes % stepMinutes)) % stepMinutes))
  return next
}

export const formatPeriodLabel = (
  view: 'month' | 'week' | 'day' | 'agenda',
  from: Date,
  to: Date,
): string => {
  if (view === 'month') {
    const label = from.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    return label.charAt(0).toUpperCase() + label.slice(1)
  }
  if (view === 'day') {
    const label = from.toLocaleDateString('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    return label.charAt(0).toUpperCase() + label.slice(1)
  }
  if (view === 'week') {
    const sameMonth = from.getMonth() === addDays(to, -1).getMonth()
    const start = from.toLocaleDateString('ru-RU', { day: 'numeric', month: sameMonth ? undefined : 'short' })
    const end = addDays(to, -1).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
    return `${start} — ${end}`
  }
  const start = from.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
  const end = addDays(to, -1).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
  return `${start} — ${end}`
}

export const weekdayLabels = (weekStartsOn: number): string[] => {
  const base = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
  if (weekStartsOn === 0) return ['Вс', ...base.slice(0, 6)]
  return base
}
