import { addDays, startOfDay } from 'date-fns'

export interface ParsedQuickEvent {
  title: string
  start: Date
  end: Date
  allDay: boolean
}

const WEEKDAYS: Record<string, number> = {
  вс: 0,
  воскресенье: 0,
  пн: 1,
  понедельник: 1,
  вт: 2,
  вторник: 2,
  ср: 3,
  среда: 3,
  среду: 3,
  чт: 4,
  четверг: 4,
  пт: 5,
  пятница: 5,
  пятницу: 5,
  сб: 6,
  суббота: 6,
  субботу: 6,
}

const HOUR = '(?:часов|часа|час|ч)'
const MIN = '(?:минут[аы]?|мин\\.?|м)'

const at = (day: Date, minutes: number): Date => {
  const result = new Date(day)
  result.setHours(0, 0, 0, 0)
  result.setMinutes(minutes)
  return result
}

const MONTHS: Record<string, number> = {
  января: 0,
  февраля: 1,
  марта: 2,
  апреля: 3,
  мая: 4,
  июня: 5,
  июля: 6,
  августа: 7,
  сентября: 8,
  октября: 9,
  ноября: 10,
  декабря: 11,
}

const applyMeridiem = (minutes: number, word?: string): number => {
  if (!word) return minutes
  const hour = Math.floor(minutes / 60)
  const lower = word.toLowerCase()
  if (lower === 'вечера' || lower === 'ночи') return hour < 12 ? minutes + 12 * 60 : minutes
  if (lower === 'дня') return hour < 11 ? minutes + 12 * 60 : minutes
  return minutes
}

const toMinutes = (hours: string, minutes?: string): number | null => {
  const hour = Number(hours)
  const minute = minutes ? Number(minutes) : 0
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null
  if (hour > 23 || minute > 59) return null
  return hour * 60 + minute
}

export const parseQuickEvent = (raw: string, base: Date = new Date()): ParsedQuickEvent => {
  let text = ` ${raw} `

  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const match = text.match(pattern)
    if (match) text = text.replace(pattern, ' ')
    return match
  }

  let allDay = Boolean(take(/(?<!\S)весь\s+день(?!\S)/i))
  let startMinutes: number | null = null
  let endMinutes: number | null = null
  let durationMinutes: number | null = null
  let day: Date | null = null

  const phrase = take(
    /(?<!\S)(?:(?:в|с)\s+)?(\d{1,2})(?::(\d{2}))?\s+до\s+(\d{1,2})(?::(\d{2}))?(?!\S)/i,
  )
  if (phrase) {
    startMinutes = toMinutes(phrase[1], phrase[2])
    endMinutes = toMinutes(phrase[3], phrase[4])
  }

  if (startMinutes == null) {
    const range = take(
      /(?<!\S)(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})(?!\S)/,
    )
    if (range) {
      startMinutes = toMinutes(range[1], range[2])
      endMinutes = toMinutes(range[3], range[4])
    }
  }

  if (startMinutes == null) {
    const prefixed = take(/(?<!\S)в\s+(\d{1,2}):(\d{2})(?!\S)/i)
    if (prefixed) startMinutes = toMinutes(prefixed[1], prefixed[2])
  }

  if (startMinutes == null) {
    const prefixedHour = take(
      /(?<!\S)в\s+(\d{1,2})(?![:\d])\s*(утра|дня|вечера|ночи)?(?!\S)/i,
    )
    if (prefixedHour) {
      const minutes = toMinutes(prefixedHour[1])
      if (minutes != null) startMinutes = applyMeridiem(minutes, prefixedHour[2])
    }
  }

  if (startMinutes == null) {
    const worded = take(/(?<!\S)(\d{1,2})\s+(утра|дня|вечера|ночи)(?!\S)/i)
    if (worded) {
      const minutes = toMinutes(worded[1])
      if (minutes != null) startMinutes = applyMeridiem(minutes, worded[2])
    }
  }

  if (startMinutes == null) {
    const single = take(/(?<!\S)(\d{1,2}):(\d{2})(?!\S)/)
    if (single) startMinutes = toMinutes(single[1], single[2])
  }

  const decimal = take(
    new RegExp(`(?<!\\S)(\\d{1,2})[.,](\\d)\\s*${HOUR}(?!\\S)`, 'i'),
  )
  if (decimal) durationMinutes = Number(decimal[1]) * 60 + Number(decimal[2]) * 6

  if (durationMinutes == null) {
    const hoursAndMinutes = take(
      new RegExp(`(?<!\\S)(\\d{1,2})\\s*${HOUR}\\s*(\\d{1,2})\\s*${MIN}?(?!\\S)`, 'i'),
    )
    if (hoursAndMinutes) {
      durationMinutes = Number(hoursAndMinutes[1]) * 60 + Number(hoursAndMinutes[2])
    }
  }

  if (durationMinutes == null) {
    const hours = take(new RegExp(`(?<!\\S)(\\d{1,2})\\s*${HOUR}(?!\\S)`, 'i'))
    if (hours) durationMinutes = Number(hours[1]) * 60
  }

  if (durationMinutes == null) {
    const minutes = take(new RegExp(`(?<!\\S)(\\d{1,3})\\s*${MIN}(?!\\S)`, 'i'))
    if (minutes) durationMinutes = Number(minutes[1])
  }

  const relative = take(/(?<!\S)(послезавтра|завтра|сегодня)(?!\S)/i)
  if (relative) {
    const word = relative[1].toLowerCase()
    const offset = word === 'сегодня' ? 0 : word === 'завтра' ? 1 : 2
    day = addDays(startOfDay(base), offset)
  } else {
    const inDays = take(/(?<!\S)через\s+(\d{1,2})\s*(?:день|дня|дней)(?!\S)/i)
    if (inDays) day = addDays(startOfDay(base), Number(inDays[1]))
  }

  if (!day) {
    const weekday = take(
      /(?<!\S)(?:(?:в|во|на)\s+)?(воскресенье|понедельник|вторник|среда|среду|четверг|пятница|пятницу|суббота|субботу|вс|пн|вт|ср|чт|пт|сб)(?!\S)/i,
    )
    if (weekday) {
      const target = WEEKDAYS[weekday[1].toLowerCase()]
      if (target !== undefined) {
        const diff = (target - base.getDay() + 7) % 7
        day = addDays(startOfDay(base), diff)
      }
    }
  }

  if (!day) {
    const explicit = take(/(?<!\S)(\d{1,2})\.(\d{2})(?:\.(\d{4}|\d{2}))?(?!\S)/)
    if (explicit) {
      const dayNumber = Number(explicit[1])
      const month = Number(explicit[2]) - 1
      if (month >= 0 && month <= 11 && dayNumber >= 1 && dayNumber <= 31) {
        const currentYear = base.getFullYear()
        const year = explicit[3]
          ? explicit[3].length === 2
            ? 2000 + Number(explicit[3])
            : Number(explicit[3])
          : currentYear
        let candidate = new Date(year, month, dayNumber)
        if (!explicit[3] && candidate < startOfDay(base)) {
          candidate = new Date(year + 1, month, dayNumber)
        }
        candidate.setHours(0, 0, 0, 0)
        day = candidate
      }
    }
  }

  if (!day) {
    const named = take(
      /(?<!\S)(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+(\d{4}))?(?!\S)/i,
    )
    if (named) {
      const dayNumber = Number(named[1])
      const month = MONTHS[named[2].toLowerCase()]
      if (month !== undefined && dayNumber >= 1 && dayNumber <= 31) {
        const year = named[3] ? Number(named[3]) : base.getFullYear()
        let candidate = new Date(year, month, dayNumber)
        if (!named[3] && candidate < startOfDay(base)) {
          candidate = new Date(year + 1, month, dayNumber)
        }
        candidate.setHours(0, 0, 0, 0)
        day = candidate
      }
    }
  }

  const dayValue = day ?? base
  const hasExplicitTime = startMinutes != null

  if (!hasExplicitTime) {
    if (allDay) {
      // handled below
    } else if (day) {
      startMinutes = 10 * 60
    } else {
      const minutesNow = base.getHours() * 60 + base.getMinutes()
      startMinutes = Math.ceil((minutesNow + 1) / 15) * 15
    }
  }

  let start: Date
  let end: Date

  if (allDay) {
    start = startOfDay(dayValue)
    end = addDays(start, 1)
  } else {
    start = at(dayValue, startMinutes ?? 10 * 60)
    if (endMinutes != null) {
      end = at(start, endMinutes)
      if (end.getTime() <= start.getTime()) end = addDays(end, 1)
    } else {
      const duration = durationMinutes ?? (hasExplicitTime ? 60 : 30)
      end = new Date(start.getTime() + Math.max(5, duration) * 60_000)
    }
  }

  const title = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:—–-]+/, '')
    .replace(/[\s,.;:—–-]+$/, '')
    .trim()

  return { title: title.length > 0 ? title : 'Новое событие', start, end, allDay }
}

export interface ParsedQuickTask {
  title: string
  priority: number | null
  estimateMinutes: number | null
  projectId: string | null
  projectName: string | null
}

export const parseQuickTask = (
  raw: string,
  projects: { id: string; name: string }[] = [],
): ParsedQuickTask => {
  let text = ` ${raw} `
  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const match = text.match(pattern)
    if (match) text = text.replace(pattern, ' ')
    return match
  }

  let priority: number | null = null
  let estimateMinutes: number | null = null
  let projectId: string | null = null
  let projectName: string | null = null

  const projectToken = /(?<!\S)#([\p{L}\p{N}_-]+)/u
  const projectMatch = text.match(projectToken)
  if (projectMatch) {
    const needle = projectMatch[1].toLowerCase()
    const project = projects.find((item) => item.name.toLowerCase() === needle)
    if (project) {
      projectId = project.id
      projectName = project.name
      text = text.replace(projectToken, ' ')
    }
  }

  const priorityMatch = take(/(?<!\S)!([1-4])(?!\S)/)
  if (priorityMatch) priority = Number(priorityMatch[1])

  const decimal = take(
    new RegExp(`(?<!\\S)~(\\d{1,2})[.,](\\d)\\s*${HOUR}(?!\\S)`, 'i'),
  )
  if (decimal) estimateMinutes = Number(decimal[1]) * 60 + Number(decimal[2]) * 6

  if (estimateMinutes == null) {
    const hours = take(
      new RegExp(`(?<!\\S)~(\\d{1,2})\\s*${HOUR}\\s*(\\d{1,2})?\\s*${MIN}?(?!\\S)`, 'i'),
    )
    if (hours) estimateMinutes = Number(hours[1]) * 60 + Number(hours[2] ?? 0)
  }

  if (estimateMinutes == null) {
    const minutes = take(new RegExp(`(?<!\\S)~(\\d{1,3})\\s*${MIN}(?!\\S)`, 'i'))
    if (minutes) estimateMinutes = Number(minutes[1])
  }

  if (estimateMinutes == null) {
    const bare = take(/(?<!\S)~(\d{1,3})(?!\S)/)
    if (bare) estimateMinutes = Number(bare[1])
  }

  const title = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:—–-]+/, '')
    .replace(/[\s,.;:—–-]+$/, '')
    .trim()

  return { title, priority, estimateMinutes, projectId, projectName }
}
