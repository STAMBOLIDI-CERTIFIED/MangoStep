import { useState } from 'react'
import { addDays, isSameDay } from 'date-fns'
import { Clock, Lock, MapPin, Pencil, Play, Trash2 } from 'lucide-react'
import type { CalendarEvent } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { formatDay, formatShortDay } from '@/lib/utils'
import { eventColor } from '@/lib/calendar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const hhmm = (date: Date): string =>
  date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

export const describeEventTime = (event: CalendarEvent): string => {
  const start = new Date(event.starts_at)
  const end = new Date(event.ends_at)
  if (event.all_day) {
    const lastDay = addDays(end, -1)
    if (isSameDay(start, lastDay)) return `${formatDay(start)} · весь день`
    return `${formatShortDay(start)} — ${formatShortDay(lastDay)} · весь день`
  }
  if (isSameDay(start, end)) return `${formatDay(start)} · ${hhmm(start)}–${hhmm(end)}`
  return `${formatShortDay(start)} ${hhmm(start)} — ${formatShortDay(end)} ${hhmm(end)}`
}

export const EventDialog = ({
  event,
  onOpenChange,
  onEdit,
}: {
  event: CalendarEvent | null
  onOpenChange: (open: boolean) => void
  onEdit: (event: CalendarEvent) => void
}): React.JSX.Element => {
  const startTimer = useAppStore((state) => state.startTimer)
  const createTask = useAppStore((state) => state.createTask)
  const linkEventTask = useAppStore((state) => state.linkEventTask)
  const removeEvent = useAppStore((state) => state.removeEvent)
  const setPage = useAppStore((state) => state.setPage)
  const [busy, setBusy] = useState(false)

  const isLocal = event?.calendar_kind === 'local'
  const color = event ? eventColor(event) : '#5B7CFF'

  const startTracking = async (): Promise<void> => {
    if (!event || busy) return
    setBusy(true)
    let taskId = event.task_id
    if (!taskId) {
      const task = await createTask({ title: event.title, priority: 3 })
      if (!task) {
        setBusy(false)
        return
      }
      taskId = task.id
      await linkEventTask(event.id, task.id)
    }
    await startTimer(taskId)
    setBusy(false)
    onOpenChange(false)
    setPage('overview')
  }

  const remove = async (): Promise<void> => {
    if (!event || busy) return
    if (!window.confirm('Удалить это событие?')) return
    setBusy(true)
    const removed = await removeEvent(event.id)
    setBusy(false)
    if (removed) onOpenChange(false)
  }

  return (
    <Dialog open={event !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border/70 px-5 py-4 pr-12">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
            {event?.calendar_name}
            {!isLocal && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-border/70 px-2 py-0.5">
                <Lock className="size-2.5" />
                только чтение
              </span>
            )}
          </div>
          <DialogTitle className="mt-1 text-lg leading-snug">{event?.title}</DialogTitle>
          <DialogDescription className="sr-only">Детали события календаря</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 px-5 py-4">
          <div className="flex items-start gap-3 text-sm">
            <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>{event ? describeEventTime(event) : ''}</span>
          </div>
          {event?.location && (
            <div className="flex items-start gap-3 text-sm">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="break-words">{event.location}</span>
            </div>
          )}
          {event?.description && (
            <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-surface/30 px-3 py-2.5 text-sm text-muted-foreground">
              {event.description}
            </div>
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 border-t border-border/70 px-5 py-3">
          <div>
            {isLocal && (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive"
                disabled={busy}
                onClick={() => void remove()}
              >
                <Trash2 />
                Удалить
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            {isLocal && event && (
              <Button variant="outline" size="sm" onClick={() => onEdit(event)}>
                <Pencil />
                Изменить
              </Button>
            )}
            <Button size="sm" disabled={busy} onClick={() => void startTracking()}>
              <Play />
              Запустить таймер
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
