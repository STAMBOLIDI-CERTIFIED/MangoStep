import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addDays,
  addMinutes,
  addMonths,
  addWeeks,
  endOfWeek,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ChevronLeft, ChevronRight, ListTodo, Plus, RefreshCw, Sparkles } from 'lucide-react'
import type { CalendarEvent, Task, TimeEntry } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { cn } from '@/lib/utils'
import {
  formatPeriodLabel,
  isTaskDeadline,
  roundUpToStep,
  TASKS_CALENDAR_ID,
  TASK_EVENT_PREFIX,
} from '@/lib/calendar'
import { parseQuickEvent } from '@/lib/nl'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/PageHeader'
import { Input } from '@/components/ui/input'
import { MonthView } from '@/components/calendar/MonthView'
import { WeekView } from '@/components/calendar/WeekView'
import { AgendaView } from '@/components/calendar/AgendaView'
import { EventDialog, describeEventTime } from '@/components/calendar/EventDialog'
import { EventFormDialog } from '@/components/calendar/EventFormDialog'
import { CalendarsDialog } from '@/components/calendar/CalendarsDialog'
import { TaskBlockDialog } from '@/components/calendar/TaskBlockDialog'
import { TaskDialog } from '@/components/TaskDialog'

type View = 'month' | 'week' | 'day' | 'agenda'

const views: { id: View; label: string }[] = [
  { id: 'month', label: 'Месяц' },
  { id: 'week', label: 'Неделя' },
  { id: 'day', label: 'День' },
  { id: 'agenda', label: 'Повестка' },
]

export const CalendarPage = (): React.JSX.Element => {
  const calendars = useAppStore((state) => state.calendars)
  const events = useAppStore((state) => state.calendarEvents)
  const tasks = useAppStore((state) => state.tasks)
  const settings = useAppStore((state) => state.settings)
  const refreshCalendars = useAppStore((state) => state.refreshCalendars)
  const loadCalendarEvents = useAppStore((state) => state.loadCalendarEvents)
  const syncCalendars = useAppStore((state) => state.syncCalendars)
  const updateEvent = useAppStore((state) => state.updateEvent)
  const createEvent = useAppStore((state) => state.createEvent)
  const setNotice = useAppStore((state) => state.setNotice)
  const setError = useAppStore((state) => state.setError)

  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [hidden, setHidden] = useState<string[]>([])
  const [selected, setSelected] = useState<CalendarEvent | null>(null)
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  const [taskOpen, setTaskOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formRange, setFormRange] = useState<{ start: string; end: string } | null>(null)
  const [calendarsOpen, setCalendarsOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([])
  const [quick, setQuick] = useState('')
  const [quickBusy, setQuickBusy] = useState(false)
  const quickRef = useRef<HTMLInputElement>(null)

  const weekStartsOn = settings?.weekStartsOn ?? 1

  const range = useMemo(() => {
    if (view === 'month') {
      const start = startOfWeek(startOfMonth(cursor), { weekStartsOn })
      return { from: start, to: addDays(start, 42) }
    }
    if (view === 'week') {
      const start = startOfWeek(cursor, { weekStartsOn })
      return { from: start, to: endOfWeek(cursor, { weekStartsOn }) }
    }
    if (view === 'day') {
      const start = startOfDay(cursor)
      return { from: start, to: addDays(start, 1) }
    }
    const start = startOfDay(cursor)
    return { from: start, to: addDays(start, 30) }
  }, [view, cursor, weekStartsOn])

  const fromIso = range.from.toISOString()
  const toIso = range.to.toISOString()
  const timeToIso = addDays(
    range.from,
    view === 'week' ? 7 : view === 'day' ? 1 : 0,
  ).toISOString()

  useEffect(() => {
    void refreshCalendars()
  }, [refreshCalendars])

  useEffect(() => {
    void loadCalendarEvents(fromIso, toIso)
  }, [loadCalendarEvents, fromIso, toIso])

  const autoSynced = useRef(false)
  useEffect(() => {
    if (autoSynced.current) return
    const stale = calendars.some(
      (calendar) =>
        calendar.kind === 'ical' &&
        (!calendar.last_synced_at ||
          Date.now() - new Date(calendar.last_synced_at).getTime() > 15 * 60_000),
    )
    if (!stale) return
    autoSynced.current = true
    void syncCalendars()
  }, [calendars, syncCalendars])

  useEffect(() => {
    if (view !== 'week' && view !== 'day') {
      setTimeEntries([])
      return
    }
    let cancelled = false
    window.timetrack.entries
      .list({ from: fromIso, to: timeToIso })
      .then((rows) => {
        if (!cancelled) setTimeEntries(rows)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [view, fromIso, timeToIso])

  const taskEvents = useMemo(
    () =>
      tasks
        .filter((task) => task.due_at && task.status !== 'done')
        .map((task): CalendarEvent => {
          const due = new Date(task.due_at as string)
          const allDay = due.getHours() === 0 && due.getMinutes() === 0
          const start = allDay ? startOfDay(due) : due
          const end = allDay ? addDays(startOfDay(due), 1) : addMinutes(due, 30)
          return {
            id: `${TASK_EVENT_PREFIX}${task.id}`,
            calendar_id: TASKS_CALENDAR_ID,
            calendar_name: 'Задачи',
            calendar_color: task.project_color ?? '#F5A524',
            calendar_kind: 'local',
            uid: null,
            title: task.title,
            description: task.notes,
            location: null,
            starts_at: start.toISOString(),
            ends_at: end.toISOString(),
            all_day: allDay,
            color: null,
            status: task.status,
            task_id: task.id,
            created_at: task.created_at,
            updated_at: task.updated_at,
          }
        })
        .filter(
          (event) =>
            new Date(event.starts_at) < range.to && new Date(event.ends_at) > range.from,
        ),
    [tasks, range],
  )

  const visibleEvents = useMemo(() => {
    const visible = events.filter((event) => !hidden.includes(event.calendar_id))
    if (!hidden.includes(TASKS_CALENDAR_ID)) visible.push(...taskEvents)
    return visible
  }, [events, hidden, taskEvents])

  const localCalendars = useMemo(
    () => calendars.filter((calendar) => calendar.kind === 'local'),
    [calendars],
  )

  const periodLabel =
    view === 'month'
      ? formatPeriodLabel('month', startOfMonth(cursor), range.to)
      : formatPeriodLabel(view, range.from, range.to)

  const shift = (direction: 1 | -1): void => {
    if (view === 'month') setCursor((current) => addMonths(current, direction))
    else if (view === 'week') setCursor((current) => addWeeks(current, direction))
    else if (view === 'day') setCursor((current) => addDays(current, direction))
    else setCursor((current) => addDays(current, 30 * direction))
  }

  const openCreate = (start: Date, end: Date): void => {
    setEditing(null)
    setFormRange({ start: start.toISOString(), end: end.toISOString() })
    setFormOpen(true)
  }

  const openEdit = (event: CalendarEvent): void => {
    setSelected(null)
    setEditing(event)
    setFormRange({ start: event.starts_at, end: event.ends_at })
    setFormOpen(true)
  }

  const openItem = (event: CalendarEvent): void => {
    if (isTaskDeadline(event)) {
      const task = tasks.find((item) => item.id === event.task_id)
      if (task) {
        setSelected(null)
        setEditingTask(task)
        setTaskOpen(true)
        return
      }
    }
    setSelected(event)
  }

  const createDefault = (): void => {
    const start = roundUpToStep(new Date(cursor), 30)
    openCreate(start, new Date(start.getTime() + 3_600_000))
  }

  const runSync = async (): Promise<void> => {
    setSyncing(true)
    await syncCalendars()
    setSyncing(false)
  }

  const toggleCalendar = (id: string): void => {
    setHidden((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const submitQuick = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const value = quick.trim()
    if (!value || quickBusy) return
    const calendar = localCalendars[0]
    if (!calendar) {
      setError('Сначала создайте локальный календарь')
      return
    }
    const parsed = parseQuickEvent(value)
    setQuickBusy(true)
    const created = await createEvent({
      calendarId: calendar.id,
      title: parsed.title,
      startsAt: parsed.start.toISOString(),
      endsAt: parsed.end.toISOString(),
      allDay: parsed.allDay,
    })
    setQuickBusy(false)
    if (created) {
      setQuick('')
      setCursor(new Date(created.starts_at))
      setNotice(`Добавлено: ${created.title} · ${describeEventTime(created)}`)
    }
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (formOpen || calendarsOpen || selected) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        shift(-1)
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        shift(1)
        return
      }
      const key = event.key.toLowerCase()
      if (key === 't') setCursor(new Date())
      else if (key === 'm') setView('month')
      else if (key === 'w') setView('week')
      else if (key === 'd') setView('day')
      else if (key === 'a') setView('agenda')
      else if (key === 'n') quickRef.current?.focus()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formOpen, calendarsOpen, selected, view])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Календарь"
        description="События, задачи с дедлайном и учтённое время"
        action={
          <>
            <Button
              variant="outline"
              size="sm"
              aria-label="Синхронизировать календари"
              disabled={syncing}
              onClick={() => void runSync()}
            >
              <RefreshCw className={cn(syncing && 'animate-spin')} />
              Обновить
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBlockOpen(true)}>
              <ListTodo />
              Задача
            </Button>
            <Button size="sm" onClick={createDefault}>
              <Plus />
              Событие
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {tasks.some((task) => task.due_at && task.status !== 'done') && (
          <button
            type="button"
            onClick={() => toggleCalendar(TASKS_CALENDAR_ID)}
            className={cn(
              'flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] transition-colors',
              hidden.includes(TASKS_CALENDAR_ID)
                ? 'border-border/40 text-muted-foreground/40'
                : 'border-border/70 bg-[rgb(var(--tint-rgb)_/_0.04)] text-foreground hover:bg-[rgb(var(--tint-rgb)_/_0.07)]',
            )}
            title={
              hidden.includes(TASKS_CALENDAR_ID)
                ? 'Показать задачи с дедлайном'
                : 'Скрыть задачи с дедлайном'
            }
          >
            <ListTodo
              className={cn(
                'size-3 text-[#F5A524]',
                hidden.includes(TASKS_CALENDAR_ID) && 'opacity-30',
              )}
            />
            Задачи
            <span className="tabular text-[10px] text-muted-foreground">{taskEvents.length}</span>
          </button>
        )}
        {calendars.map((calendar) => {
          const off = hidden.includes(calendar.id)
          return (
            <button
              key={calendar.id}
              type="button"
              onClick={() => toggleCalendar(calendar.id)}
              className={cn(
                'flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] transition-colors',
                off
                  ? 'border-border/40 text-muted-foreground/40'
                  : 'border-border/70 bg-[rgb(var(--tint-rgb)_/_0.04)] text-foreground hover:bg-[rgb(var(--tint-rgb)_/_0.07)]',
              )}
              title={off ? 'Показать календарь' : 'Скрыть календарь'}
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: calendar.color, opacity: off ? 0.3 : 1 }}
              />
              {calendar.name}
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => setCalendarsOpen(true)}
          className="flex items-center gap-1 rounded border border-dashed border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <Plus className="size-3" />
          Календарь
        </button>
      </div>

      <form onSubmit={(event) => void submitQuick(event)} className="relative">
        <Sparkles className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary/80" />
        <Input
          ref={quickRef}
          value={quick}
          disabled={quickBusy}
          onChange={(event) => setQuick(event.target.value)}
          placeholder="Быстро: завтра 15:00 созвон 45м · в пятницу весь день"
          className="h-9 pl-9 pr-20"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground">
          Enter
        </span>
      </form>

      <p className="text-[11px] text-muted-foreground">
        Совет: тяните по сетке дня или недели, чтобы создать событие; перетаскивайте
        локальное событие по вертикали, чтобы сдвинуть время.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon-sm" aria-label="Назад" onClick={() => shift(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Сегодня
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Вперёд" onClick={() => shift(1)}>
            <ChevronRight />
          </Button>
          <span className="ml-1.5 text-sm font-medium">{periodLabel}</span>
        </div>
        <div className="flex rounded-md border border-border bg-card p-0.5">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={cn(
                'rounded px-2.5 py-1 text-[11px] transition-colors',
                view === item.id
                  ? 'bg-secondary font-medium text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {view === 'month' && (
        <MonthView
          cursor={cursor}
          weekStartsOn={weekStartsOn}
          events={visibleEvents}
          onOpen={openItem}
          onOpenDay={(day) => {
            setCursor(day)
            setView('day')
          }}
        />
      )}

      {(view === 'week' || view === 'day') && (
        <WeekView
          cursor={cursor}
          weekStartsOn={weekStartsOn}
          events={visibleEvents}
          timeEntries={timeEntries}
          dayCount={view === 'day' ? 1 : 7}
          onCreate={openCreate}
          onOpen={openItem}
          onReschedule={(event, start, end) => {
            void updateEvent({
              id: event.id,
              startsAt: start.toISOString(),
              endsAt: end.toISOString(),
            })
          }}
        />
      )}

      {view === 'agenda' && (
        <AgendaView
          from={range.from}
          to={range.to}
          events={visibleEvents}
          onOpen={openItem}
        />
      )}

      <EventDialog
        event={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
        onEdit={openEdit}
      />

      <TaskDialog
        open={taskOpen}
        onOpenChange={(open) => {
          setTaskOpen(open)
          if (!open) setEditingTask(null)
        }}
        task={editingTask}
      />

      <EventFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        calendars={localCalendars}
        event={editing}
        defaultStart={formRange?.start}
        defaultEnd={formRange?.end}
      />

      <CalendarsDialog open={calendarsOpen} onOpenChange={setCalendarsOpen} />
      <TaskBlockDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        calendars={localCalendars}
        defaultDate={cursor}
      />
    </div>
  )
}
