import ical from 'node-ical'
import type { EventInstance, VEvent } from 'node-ical'
import type { CalendarSyncResult } from '@shared/types'
import * as calendarRepo from '../db/calendar'
import type { IcalItem } from '../db/calendar'
import { log } from '../logger'

const DAY = 86_400_000
const MAX_ITEMS = 8_000
const WINDOW_BACK_DAYS = 180
const WINDOW_AHEAD_DAYS = 730

const text = (value: unknown): string | null => {
  if (value === null || value === undefined) return null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof value === 'object' && 'val' in value) {
    const inner = (value as { val?: unknown }).val
    return inner === null || inner === undefined ? null : text(inner)
  }
  const rendered = String(value).trim()
  return rendered.length > 0 ? rendered : null
}

const clampTitle = (value: string | null): string =>
  (value ?? 'Без названия').slice(0, 300)

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const parseIcal = (body: string, now = new Date()): IcalItem[] => {
  const data = ical.sync.parseICS(body) as Record<string, unknown>
  const from = new Date(now.getTime() - WINDOW_BACK_DAYS * DAY)
  const to = new Date(now.getTime() + WINDOW_AHEAD_DAYS * DAY)
  const items = new Map<string, IcalItem>()

  for (const raw of Object.values(data)) {
    const event = raw as VEvent | undefined
    if (!event || event.type !== 'VEVENT') continue
    if (event.status === 'CANCELLED') continue
    const uid = text(event.uid)
    if (!uid) continue

    if (event.rrule) {
      let instances: EventInstance[] = []
      try {
        instances = ical.expandRecurringEvent(event, {
          from,
          to,
          expandOngoing: true,
          maxIterations: 5_000,
        })
      } catch (error) {
        log.warn(`Could not expand recurring event ${uid}: ${errorMessage(error)}`)
        continue
      }
      for (const instance of instances) {
        if (items.size >= MAX_ITEMS) break
        const start = instance.start
        const end = instance.end ?? new Date(start.getTime() + (instance.isFullDay ? DAY : 3_600_000))
        if (end.getTime() < from.getTime() || start.getTime() > to.getTime()) continue
        const key = `${uid}::${start.toISOString()}`
        if (items.has(key)) continue
        items.set(key, {
          uid: key,
          title: clampTitle(text(instance.summary) ?? text(event.summary)),
          description: text(event.description),
          location: text(event.location),
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          allDay: instance.isFullDay,
        })
      }
      continue
    }

    const start = event.start
    if (!start) continue
    const allDay = event.datetype === 'date'
    const end = event.end ?? new Date(start.getTime() + (allDay ? DAY : 3_600_000))
    if (end.getTime() < from.getTime() || start.getTime() > to.getTime()) continue
    if (items.size >= MAX_ITEMS) break
    items.set(uid, {
      uid,
      title: clampTitle(text(event.summary)),
      description: text(event.description),
      location: text(event.location),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      allDay,
    })
  }

  return [...items.values()]
}

export const fetchIcal = async (url: string): Promise<IcalItem[]> => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(25_000),
    redirect: 'follow',
    headers: {
      'user-agent': 'MangoStep/0.1 (iCal import)',
      accept: 'text/calendar, text/plain;q=0.9, */*;q=0.5',
    },
  })
  if (!response.ok) throw new Error(`Google ответил HTTP ${response.status}`)
  const body = await response.text()
  if (!body.includes('BEGIN:VCALENDAR')) {
    throw new Error('Ответ не похож на iCal-календарь. Проверьте ссылку.')
  }
  return parseIcal(body)
}

export const syncCalendarById = async (id: string): Promise<CalendarSyncResult> => {
  const calendar = await calendarRepo.getCalendar(id)
  if (calendar.kind !== 'ical') throw new Error('Это локальный календарь')
  if (!calendar.ical_url) throw new Error('У календаря нет iCal-ссылки')

  try {
    const items = await fetchIcal(calendar.ical_url)
    const result = await calendarRepo.replaceIcalEvents(id, items)
    await calendarRepo.markCalendarSynced(id)
    log.info(`iCal sync "${calendar.name}": +${result.imported} -${result.removed}`)
    return result
  } catch (error) {
    await calendarRepo.markCalendarError(id, errorMessage(error))
    throw error
  }
}

export const syncAllCalendars = async (): Promise<CalendarSyncResult> => {
  const calendars = await calendarRepo.listIcalCalendars()
  let imported = 0
  let removed = 0
  for (const calendar of calendars) {
    try {
      const result = await syncCalendarById(calendar.id)
      imported += result.imported
      removed += result.removed
    } catch (error) {
      log.warn(`iCal sync failed for "${calendar.name}": ${errorMessage(error)}`)
    }
  }
  return { imported, removed }
}
