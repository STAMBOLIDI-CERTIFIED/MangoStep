import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import type { CalendarSource } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { formatDue } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const fieldClass =
  'h-9 w-full rounded-lg border border-border/70 bg-background/40 px-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40 [color-scheme:dark]'

const durations = [30, 45, 60, 90, 120, 180]

export const TaskBlockDialog = ({
  open,
  onOpenChange,
  calendars,
  defaultDate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  calendars: CalendarSource[]
  defaultDate: Date
}): React.JSX.Element => {
  const tasks = useAppStore((state) => state.tasks)
  const createEvent = useAppStore((state) => state.createEvent)
  const linkEventTask = useAppStore((state) => state.linkEventTask)
  const setNotice = useAppStore((state) => state.setNotice)
  const [taskId, setTaskId] = useState('')
  const [calendarId, setCalendarId] = useState('')
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('10:00')
  const [duration, setDuration] = useState('60')
  const [busy, setBusy] = useState(false)

  const openTasks = useMemo(
    () =>
      [...tasks]
        .filter((task) => task.status !== 'done')
        .sort((a, b) => {
          const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY
          const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY
          if (aDue !== bDue) return aDue - bDue
          return a.priority - b.priority
        }),
    [tasks],
  )

  useEffect(() => {
    if (!open) return
    setTaskId((current) => (current && openTasks.some((task) => task.id === current) ? current : (openTasks[0]?.id ?? '')))
    setCalendarId((current) => (current && calendars.some((item) => item.id === current) ? current : (calendars[0]?.id ?? '')))
    setDate(format(defaultDate, 'yyyy-MM-dd'))
    setStartTime(format(defaultDate, 'HH:mm'))
    setDuration('60')
    setBusy(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultDate.getTime(), openTasks.length, calendars.length])

  const save = async (): Promise<void> => {
    const task = openTasks.find((item) => item.id === taskId)
    if (!task || !calendarId || busy) return
    const [hours, minutes] = startTime.split(':').map(Number)
    const start = new Date(`${date}T00:00`)
    start.setHours(hours || 0, minutes || 0, 0, 0)
    const end = new Date(start.getTime() + Number(duration) * 60_000)
    setBusy(true)
    const event = await createEvent({
      calendarId,
      title: task.title,
      description: task.notes ?? null,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
    })
    if (event) await linkEventTask(event.id, task.id)
    setBusy(false)
    if (event) {
      setNotice(`Заблокировано: ${task.title}`)
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Заблокировать время под задачу</DialogTitle>
          <DialogDescription>
            Событие появится в календаре и сохранит связь с задачей.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-[11px] text-muted-foreground">Задача</label>
            <NativeSelect
              value={taskId}
              onChange={(event) => setTaskId(event.target.value)}
              className="mt-1"
            >
              {openTasks.length === 0 && <option value="">Нет открытых задач</option>}
              {openTasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                  {task.due_at ? ` · ${formatDue(task.due_at)}` : ''}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">Календарь</label>
              <NativeSelect
                value={calendarId}
                onChange={(event) => setCalendarId(event.target.value)}
                className="mt-1"
              >
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Длительность</label>
              <NativeSelect
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                className="mt-1"
              >
                {durations.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes < 60
                      ? `${minutes} мин`
                      : `${Math.floor(minutes / 60)} ч${minutes % 60 ? ` ${minutes % 60} мин` : ''}`}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">Дата</label>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={`${fieldClass} mt-1`}
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Начало</label>
              <input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                className={`${fieldClass} mt-1`}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button
            disabled={!taskId || !calendarId || busy || openTasks.length === 0}
            onClick={() => void save()}
          >
            Заблокировать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
