import { useEffect, useState } from 'react'
import { addDays, format, startOfDay } from 'date-fns'
import type { CalendarEvent, CalendarSource } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

export const EventFormDialog = ({
  open,
  onOpenChange,
  calendars,
  event,
  defaultStart,
  defaultEnd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  calendars: CalendarSource[]
  event?: CalendarEvent | null
  defaultStart?: string
  defaultEnd?: string
}): React.JSX.Element => {
  const createEvent = useAppStore((state) => state.createEvent)
  const updateEvent = useAppStore((state) => state.updateEvent)
  const removeEvent = useAppStore((state) => state.removeEvent)

  const [title, setTitle] = useState('')
  const [calendarId, setCalendarId] = useState('')
  const [allDay, setAllDay] = useState(false)
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('10:00')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const start = event ? new Date(event.starts_at) : new Date(defaultStart ?? Date.now())
    const end = event
      ? new Date(event.ends_at)
      : new Date(defaultEnd ?? start.getTime() + 3_600_000)
    setTitle(event?.title ?? '')
    setCalendarId(event?.calendar_id ?? calendars[0]?.id ?? '')
    setAllDay(event?.all_day ?? false)
    setDate(format(start, 'yyyy-MM-dd'))
    setStartTime(format(start, 'HH:mm'))
    setEndTime(format(end, 'HH:mm'))
    setLocation(event?.location ?? '')
    setDescription(event?.description ?? '')
    setBusy(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event, defaultStart, defaultEnd])

  useEffect(() => {
    if (open && !calendarId && calendars[0]) setCalendarId(calendars[0].id)
  }, [open, calendarId, calendars])

  const save = async (): Promise<void> => {
    if (!title.trim() || !calendarId || busy) return
    const base = startOfDay(new Date(`${date}T00:00`))
    let startsAt: Date
    let endsAt: Date
    if (allDay) {
      startsAt = base
      endsAt = addDays(base, 1)
    } else {
      const [sh, sm] = startTime.split(':').map(Number)
      const [eh, em] = endTime.split(':').map(Number)
      startsAt = new Date(base)
      startsAt.setHours(sh || 0, sm || 0, 0, 0)
      endsAt = new Date(base)
      endsAt.setHours(eh || 0, em || 0, 0, 0)
      if (endsAt <= startsAt) endsAt = addDays(endsAt, 1)
    }

    setBusy(true)
    const payload = {
      title: title.trim(),
      description: description.trim() ? description : null,
      location: location.trim() ? location : null,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      allDay,
    }
    const ok = event
      ? await updateEvent({ id: event.id, ...payload })
      : Boolean(await createEvent({ calendarId, ...payload }))
    setBusy(false)
    if (ok) onOpenChange(false)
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border/70 px-5 py-4 pr-12">
          <DialogTitle>{event ? 'Изменить событие' : 'Новое событие'}</DialogTitle>
          <DialogDescription className="sr-only">Форма события календаря</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 px-5 py-4">
          <Input
            autoFocus
            value={title}
            onChange={(changed) => setTitle(changed.target.value)}
            placeholder="Название события"
            className="h-10 text-base"
          />

          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">Календарь</label>
              <NativeSelect
                value={calendarId}
                onChange={(changed) => setCalendarId(changed.target.value)}
                className="mt-1"
              >
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <label className="flex h-9 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(changed) => setAllDay(changed.target.checked)}
                className="size-4"
              />
              Весь день
            </label>
          </div>

          <div className={allDay ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-3 gap-2'}>
            <div>
              <label className="text-[11px] text-muted-foreground">Дата</label>
              <input
                type="date"
                value={date}
                onChange={(changed) => setDate(changed.target.value)}
                className={`${fieldClass} mt-1`}
              />
            </div>
            {!allDay && (
              <>
                <div>
                  <label className="text-[11px] text-muted-foreground">Начало</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(changed) => setStartTime(changed.target.value)}
                    className={`${fieldClass} mt-1`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Конец</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(changed) => setEndTime(changed.target.value)}
                    className={`${fieldClass} mt-1`}
                  />
                </div>
              </>
            )}
          </div>

          <div>
            <label className="text-[11px] text-muted-foreground">Место</label>
            <Input
              value={location}
              onChange={(changed) => setLocation(changed.target.value)}
              placeholder="Необязательно"
              className="mt-1 h-9"
            />
          </div>

          <div>
            <label className="text-[11px] text-muted-foreground">Описание</label>
            <textarea
              value={description}
              onChange={(changed) => setDescription(changed.target.value)}
              rows={4}
              placeholder="Необязательно"
              className="mt-1 w-full resize-none rounded-lg border border-border/70 bg-background/40 px-2.5 py-2 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 border-t border-border/70 px-5 py-3">
          <div>
            {event && (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive"
                disabled={busy}
                onClick={() => void remove()}
              >
                Удалить
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button size="sm" disabled={!title.trim() || !calendarId || busy} onClick={() => void save()}>
              {event ? 'Сохранить' : 'Создать'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
