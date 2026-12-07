import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs))

export const formatClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

export const formatDuration = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds))
  if (safe === 0) return '0 мин'
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  if (hours > 0) return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`
  if (minutes > 0) return `${minutes} мин`
  return `${safe} сек`
}

export const formatEstimate = (minutes: number | null): string => {
  if (minutes === null) return '—'
  if (minutes === 0) return '0 мин'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours > 0) return rest > 0 ? `${hours} ч ${rest} мин` : `${hours} ч`
  return `${rest} мин`
}

export const plural = (value: number, one: string, few: string, many: string): string => {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export const formatTime = (iso: string): string =>
  new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export const formatDay = (iso: string | Date): string =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' }).format(
    typeof iso === 'string' ? new Date(iso) : iso,
  )

export const formatShortDay = (iso: string | Date): string =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(
    typeof iso === 'string' ? new Date(iso) : iso,
  )

export const localDayKey = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export const startOfToday = (): Date => {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

export const rangeForDays = (days: number): { from: string; to: string } => {
  const from = startOfToday()
  from.setDate(from.getDate() - (days - 1))
  const to = new Date()
  to.setHours(23, 59, 59, 999)
  return { from: from.toISOString(), to: to.toISOString() }
}

export const toDateTimeLocal = (date: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const priorityLabel = (priority: number): string => {
  if (priority <= 1) return 'Критический'
  if (priority === 2) return 'Высокий'
  if (priority === 3) return 'Обычный'
  return 'Низкий'
}

export const priorityTone = (priority: number): string => {
  if (priority <= 1) return 'text-destructive'
  if (priority === 2) return 'text-warning'
  return 'text-muted-foreground'
}

export const statusLabel: Record<string, string> = {
  backlog: 'Backlog',
  in_progress: 'В работе',
  done: 'Готово',
}

export const dueTone = (iso: string | null): string => {
  if (!iso) return 'text-muted-foreground'
  const due = new Date(iso)
  const now = new Date()
  if (due.getTime() < now.getTime()) return 'text-destructive'
  const today = new Date(now)
  today.setHours(23, 59, 59, 999)
  if (due <= today) return 'text-warning'
  return 'text-muted-foreground'
}

export const formatDue = (iso: string | null): string => {
  if (!iso) return 'Без срока'
  const due = new Date(iso)
  const now = new Date()
  const startToday = new Date(now)
  startToday.setHours(0, 0, 0, 0)
  const startDue = new Date(due)
  startDue.setHours(0, 0, 0, 0)
  const days = Math.round((startDue.getTime() - startToday.getTime()) / 86_400_000)
  const hasTime = due.getHours() !== 0 || due.getMinutes() !== 0
  const time = hasTime
    ? `, ${due.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
    : ''
  if (days < 0) return `Просрочено · ${formatShortDay(due)}${time}`
  if (days === 0) return `Сегодня${time}`
  if (days === 1) return `Завтра${time}`
  if (days < 7) {
    return due.toLocaleDateString('ru-RU', { weekday: 'short' }) + time
  }
  return formatShortDay(due) + time
}

export const toggleMarkdownCheckbox = (content: string, index: number): string => {
  let seen = -1
  return content.replace(
    /(^|\n)(\s*[-*+] \[)([ xX])(\])/g,
    (match, prefix: string, start: string, mark: string, end: string) => {
      seen += 1
      if (seen !== index) return match
      return `${prefix}${start}${mark.toLowerCase() === 'x' ? ' ' : 'x'}${end}`
    },
  )
}
