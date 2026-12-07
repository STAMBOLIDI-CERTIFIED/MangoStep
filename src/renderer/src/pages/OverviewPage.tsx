import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  CalendarRange,
  Clock3,
  Flame,
  ListTodo,
  NotebookPen,
  Pause,
  Play,
  Square,
  TrendingUp,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'
import type { Task } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { useNow } from '@/lib/useNow'
import { ElapsedClock } from '@/components/ElapsedClock'
import {
  cn,
  dueTone,
  formatDue,
  formatDuration,
  formatShortDay,
  formatTime,
  localDayKey,
  plural,
} from '@/lib/utils'
import { describeEventTime } from '@/components/calendar/EventDialog'
import { PageHeader } from '@/components/PageHeader'
import { SkillDevelopmentCard } from '@/components/SkillDevelopmentCard'
import { KpiCard } from '@/components/KpiCard'
import { PomodoroDialog } from '@/components/PomodoroDialog'
import { TaskNotesDialog } from '@/components/TaskNotesDialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { GoalRing } from '@/components/GoalRing'

const statusLabel: Record<Task['status'], string> = {
  backlog: 'К выполнению',
  in_progress: 'В работе',
  done: 'Готово',
}

const statusDot: Record<Task['status'], string> = {
  backlog: 'bg-muted-foreground/40',
  in_progress: 'bg-foreground',
  done: 'bg-success',
}

export const OverviewPage = (): React.JSX.Element => {
  const timer = useAppStore((state) => state.timer)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const summary = useAppStore((state) => state.summary)
  const entries = useAppStore((state) => state.entries)
  const daily = useAppStore((state) => state.daily)
  const settings = useAppStore((state) => state.settings)
  const streak = useAppStore((state) => state.streak)
  const upcoming = useAppStore((state) => state.upcoming)
  const refreshUpcoming = useAppStore((state) => state.refreshUpcoming)
  const startEventTimer = useAppStore((state) => state.startEventTimer)
  const startTimer = useAppStore((state) => state.startTimer)
  const pauseTimer = useAppStore((state) => state.pauseTimer)
  const resumeTimer = useAppStore((state) => state.resumeTimer)
  const stopTimer = useAppStore((state) => state.stopTimer)
  const createTask = useAppStore((state) => state.createTask)
  const setPage = useAppStore((state) => state.setPage)
  const setReportsTab = useAppStore((state) => state.setReportsTab)
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('')
  const [busy, setBusy] = useState(false)
  const [pomodoroOpen, setPomodoroOpen] = useState(false)
  const [notesTask, setNotesTask] = useState<Task | null>(null)

  const running = Boolean(timer?.task_id && timer.segment_started_at)
  const now = useNow(1000, running)
  const activeTask = timer?.task_id
    ? (tasks.find((task) => task.id === timer.task_id) ?? null)
    : null

  const headerMeta = useMemo(() => {
    const current = new Date()
    const hour = current.getHours()
    const greeting =
      hour < 5
        ? 'Доброй ночи'
        : hour < 12
          ? 'Доброе утро'
          : hour < 18
            ? 'Добрый день'
            : 'Добрый вечер'
    const date = current.toLocaleDateString('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    return { greeting, date }
  }, [])

  const todayEntries = useMemo(() => {
    const today = localDayKey(new Date())
    return entries
      .filter((entry) => localDayKey(new Date(entry.started_at)) === today)
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .slice(0, 8)
  }, [entries])

  const focusTasks = useMemo(() => {
    const score = (task: Task): number => {
      const due = task.due_at ? new Date(task.due_at).getTime() : Number.POSITIVE_INFINITY
      return due + task.priority * 60_000
    }
    return tasks
      .filter((task) => task.status !== 'done')
      .sort((a, b) => score(a) - score(b))
      .slice(0, 3)
  }, [tasks])
  const focusEstimate = focusTasks.reduce((sum, task) => sum + (task.estimate_minutes ?? 0), 0)

  const chartData = useMemo(
    () =>
      daily.slice(-7).map((point) => ({
        day: point.day,
        seconds: point.seconds,
        plot: Math.max(point.seconds, 60),
      })),
    [daily],
  )
  const chartMax = useMemo(
    () =>
      chartData.reduce(
        (best, point, index) => (point.seconds > chartData[best].seconds ? index : best),
        0,
      ),
    [chartData],
  )
  const sparkline = useMemo(() => daily.slice(-7).map((point) => point.seconds), [daily])
  const averageSessionPoints = useMemo(() => {
    const byDay = new Map<string, { total: number; count: number }>()
    for (const entry of entries) {
      const day = localDayKey(new Date(entry.started_at))
      const current = byDay.get(day) ?? { total: 0, count: 0 }
      current.total += entry.duration_seconds
      current.count += 1
      byDay.set(day, current)
    }
    return daily.slice(-7).map((point) => {
      const value = byDay.get(point.day)
      return value && value.count > 0 ? Math.round(value.total / value.count) : 0
    })
  }, [daily, entries])

  useEffect(() => {
    void refreshUpcoming()
    const id = setInterval(() => void refreshUpcoming(), 5 * 60_000)
    return () => clearInterval(id)
  }, [refreshUpcoming])

  const goalSeconds = Math.max(30, settings?.dailyGoalMinutes ?? 360) * 60
  const todaySeconds = summary?.today_seconds ?? 0
  const goalRatio = todaySeconds / goalSeconds
  const goalRemaining = Math.max(0, goalSeconds - todaySeconds)

  const nextEvent = upcoming[0] ?? null
  const nextEventMeta = useMemo(() => {
    if (!nextEvent) return null
    if (nextEvent.all_day) return 'весь день'
    const start = new Date(nextEvent.starts_at).getTime()
    const end = new Date(nextEvent.ends_at).getTime()
    if (start <= now && end > now) return 'сейчас'
    const diff = start - now
    if (diff <= 0) return 'сейчас'
    if (diff < 60_000) return 'меньше минуты'
    if (diff < 3_600_000) return `через ${Math.round(diff / 60_000)} мин`
    if (diff < 86_400_000) return `через ${Math.round(diff / 3_600_000)} ч`
    return `через ${Math.round(diff / 86_400_000)} дн`
  }, [nextEvent, now])

  const quickStart = async (): Promise<void> => {
    const trimmed = title.trim()
    if (!trimmed || busy) return
    setBusy(true)
    const task = await createTask({
      title: trimmed,
      projectId: projectId || null,
      priority: 3,
    })
    if (task) {
      await startTimer(task.id)
      setTitle('')
    }
    setBusy(false)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={headerMeta.greeting}
        description={`${headerMeta.date} · Управляйте задачами и временем в одном месте.`}
        action={
          <>
            <div className="flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-[12px]">
              <CalendarRange className="size-4 text-muted-foreground" />
              <span className="text-muted-foreground">Сегодня</span>
              <span className="tabular font-medium">{formatDuration(todaySeconds)}</span>
            </div>
            <Button variant="outline" onClick={() => setPomodoroOpen(true)}>
              <Flame />
              Помодоро
            </Button>
          </>
        }
      />

      <SkillDevelopmentCard />

      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard
          label="Средняя сессия"
          value={`≈ ${formatDuration(summary?.average_entry_seconds ?? 0)}`}
          hint="по записям за месяц"
          icon={<Clock3 />}
          points={averageSessionPoints}
        />
        <KpiCard
          label="На этой неделе"
          value={formatDuration(summary?.week_seconds ?? 0)}
          hint="с понедельника"
          icon={<CalendarRange />}
          points={sparkline}
        />
        <KpiCard
          label="В этом месяце"
          value={formatDuration(summary?.month_seconds ?? 0)}
          hint={`${summary?.entries_count ?? 0} ${plural(summary?.entries_count ?? 0, 'запись', 'записи', 'записей')}`}
          icon={<TrendingUp />}
          points={daily.map((point) => point.seconds)}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold">Текущая сессия</h2>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {timer?.task_id
                  ? `${timer.task_title}${timer.project_name ? ` · ${timer.project_name}` : ''}`
                  : 'Запустите таймер на задаче или начните с быстрого старта'}
              </p>
            </div>
            <Badge
              variant={running ? 'default' : timer?.task_id ? 'warning' : 'secondary'}
              className="shrink-0"
            >
              {running ? 'Идёт учёт' : timer?.task_id ? 'Пауза' : 'Не запущена'}
            </Badge>
          </div>
          <div className="border-t border-dashed border-border" />
          {timer?.task_id ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5">
              <ElapsedClock
                timer={timer}
                className="tabular text-[44px] font-semibold leading-none tracking-[-0.04em]"
              />
              <div className="min-w-[180px] flex-1">
                <div className="truncate text-[14px] font-medium">{timer.task_title}</div>
                {timer.description && timer.description !== timer.task_title && (
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {timer.description}
                  </div>
                )}
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      running ? 'animate-pulse bg-success' : 'bg-warning',
                    )}
                  />
                  {running ? 'таймер работает' : 'на паузе'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {running ? (
                  <Button onClick={() => void pauseTimer()}>
                    <Pause />
                    Пауза
                  </Button>
                ) : (
                  <Button onClick={() => void resumeTimer()}>
                    <Play />
                    Продолжить
                  </Button>
                )}
                <Button variant="outline" onClick={() => void stopTimer()}>
                  <Square />
                  Стоп
                </Button>
                <Button
                  variant="outline"
                  aria-label="Заметки"
                  disabled={!activeTask}
                  className="px-2.5"
                  onClick={() => setNotesTask(activeTask)}
                >
                  <NotebookPen />
                </Button>
              </div>
            </div>
          ) : (
            <div className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[12px] font-medium">
                  <Zap className="size-4" />
                  Быстрый старт
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Enter — создать задачу и запустить таймер
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  autoFocus
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void quickStart()
                  }}
                  placeholder="Что делаете сегодня?"
                  className="h-11 min-w-[220px] flex-1 rounded-md border border-input bg-card px-3.5 text-[13px] placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <NativeSelect
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  className="h-11 w-44"
                >
                  <option value="">Без проекта</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </NativeSelect>
                <Button
                  aria-label="Старт"
                  disabled={!title.trim() || busy}
                  className="h-11 w-11 px-0"
                  onClick={() => void quickStart()}
                >
                  <Play className="fill-current" />
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card aria-label="Дневная цель" className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Дневная цель</h2>
            {streak > 0 && (
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Flame className="size-3.5 text-warning" />
                {streak} {plural(streak, 'день', 'дня', 'дней')}
              </span>
            )}
          </div>
          <div className="mt-3 border-t border-dashed border-border" />
          <div className="mt-4 flex items-center gap-5">
            <div className="relative shrink-0">
              <GoalRing ratio={goalRatio} size={78} stroke={7} />
              <span className="tabular absolute inset-0 flex items-center justify-center text-[13px] font-semibold">
                {Math.round(Math.min(1, goalRatio) * 100)}%
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="tabular text-[26px] font-semibold leading-none">
                {formatDuration(todaySeconds)}
              </div>
              <div className="mt-1.5 text-[11px] text-muted-foreground">
                из {formatDuration(goalSeconds)}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  {goalRemaining > 0
                    ? `Осталось ${formatDuration(goalRemaining)}`
                    : 'Цель выполнена'}
                </span>
                <button
                  type="button"
                  className="transition-colors hover:text-foreground"
                  onClick={() => setPage('settings')}
                >
                  Изменить
                </button>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <div>
              <h2 className="text-[15px] font-semibold">Динамика за 7 дней</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Среднее в день {formatDuration(Math.round((summary?.week_seconds ?? 0) / 7))}
              </p>
            </div>
            <span className="rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground">
              {formatDuration(summary?.week_seconds ?? 0)}
            </span>
          </div>
          <div className="border-t border-dashed border-border" />
          <div className="min-h-[240px] w-full flex-1 px-3 py-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="day"
                  tickFormatter={(value: string) => formatShortDay(`${value}T12:00:00`)}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--secondary) / 0.6)' }}
                  contentStyle={{
                    background: 'hsl(var(--foreground))',
                    border: 'none',
                    borderRadius: 8,
                    fontSize: 12,
                    color: 'hsl(var(--background))',
                  }}
                  labelStyle={{ color: 'hsl(var(--background) / 0.7)' }}
                  labelFormatter={(label) => formatShortDay(`${String(label)}T12:00:00`)}
                  formatter={(value, _name, item) => [
                    formatDuration(
                      Number((item?.payload as { seconds?: number } | undefined)?.seconds ?? value),
                    ),
                    'Время',
                  ]}
                />
                <Bar dataKey="plot" radius={[4, 4, 0, 0]} maxBarSize={38}>
                  {chartData.map((point, index) => (
                    <Cell
                      key={point.day}
                      fill={
                        index === chartMax && point.seconds > 0
                          ? 'hsl(var(--foreground))'
                          : 'hsl(var(--muted-foreground) / 0.22)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold">Фокус дня</h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {focusTasks.length > 0
                    ? `${focusTasks.length} ${plural(focusTasks.length, 'задача', 'задачи', 'задач')}${focusEstimate > 0 ? ` · ${formatDuration(focusEstimate * 60)}` : ''}`
                    : 'Ближайшие дедлайны и приоритеты'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPage('tasks')}
                className="flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
              >
                Все задачи
                <ArrowRight className="size-3" />
              </button>
            </div>
            <div className="border-t border-border/60" />
            {focusTasks.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
                <ListTodo className="size-5 text-muted-foreground/60" />
                <p className="text-[12px] text-muted-foreground">Нет открытых задач</p>
                <Button variant="outline" size="sm" onClick={() => setPage('tasks')}>
                  Создать задачу
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                {focusTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    title={task.title}
                    onClick={() => void startTimer(task.id)}
                    className="group flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-secondary/30"
                  >
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold"
                      style={{
                        backgroundColor: `${task.project_color ?? '#94a3b8'}1a`,
                        color: task.project_color ?? '#64748b',
                      }}
                    >
                      {(task.project_name ?? task.title).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium">{task.title}</span>
                      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[10px] text-muted-foreground">
                        <span className="truncate">{task.project_name ?? 'Без проекта'}</span>
                        {task.due_at && (
                          <span className={cn('shrink-0', dueTone(task.due_at))}>
                            · {formatDue(task.due_at)}
                          </span>
                        )}
                        {task.tracked_seconds > 0 && (
                          <span className="shrink-0">
                            · {formatDuration(task.tracked_seconds)}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn('size-1.5 rounded-full', statusDot[task.status])}
                        title={statusLabel[task.status]}
                      />
                      <Play className="size-3.5 text-muted-foreground/60 transition-colors group-hover:text-foreground" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Ближайшее событие</h2>
              {nextEventMeta && <span className="text-[11px] text-muted-foreground">{nextEventMeta}</span>}
            </div>
            <div className="mt-3 border-t border-dashed border-border" />
            {nextEvent ? (
              <>
                <div className="mt-4 flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary">
                    <CalendarClock className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{nextEvent.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {describeEventTime(nextEvent)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  {Boolean(timer?.task_id) && timer?.task_id === nextEvent.task_id ? (
                    <Badge>уже идёт</Badge>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void startEventTimer(nextEvent)}
                    >
                      <Play />
                      Запустить
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <CalendarClock className="size-5 text-muted-foreground/60" />
                <p className="text-[12px] text-muted-foreground">Событий на ближайшее время нет</p>
                <Button variant="outline" size="sm" onClick={() => setPage('calendar')}>
                  Открыть календарь
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold">Записи за сегодня</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {todayEntries.length > 0
                ? `${todayEntries.length} ${plural(todayEntries.length, 'запись', 'записи', 'записей')}`
                : 'Нет учтённого времени'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReportsTab('entries')
              setPage('reports')
            }}
            className="flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Все записи
            <ArrowRight className="size-3" />
          </button>
        </div>
        <div className="border-t border-border/60" />
        <table className="crm-table">
          <thead>
            <tr>
              <th className="w-[150px]">Время</th>
              <th>Задача</th>
              <th className="w-[180px]">Проект</th>
              <th className="w-[110px]">Источник</th>
              <th className="w-[120px] text-right">Длительность</th>
            </tr>
          </thead>
          <tbody>
            {todayEntries.length === 0 ? (
              <tr>
                <td colSpan={5} className="h-20 text-center text-[12px] text-muted-foreground">
                  Сегодня ещё нет записей
                </td>
              </tr>
            ) : (
              todayEntries.map((entry) => (
                <tr key={entry.id}>
                  <td className="tabular text-[12px] text-muted-foreground">
                    {formatTime(entry.started_at)} — {formatTime(entry.ended_at)}
                  </td>
                  <td className="max-w-0 truncate text-[12px]">
                    {entry.description || entry.task_title || 'Без описания'}
                  </td>
                  <td className="max-w-0 truncate text-[12px] text-muted-foreground">
                    <span className="flex items-center gap-2">
                      <span
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.project_color ?? '#94a3b8' }}
                      />
                      <span className="truncate">{entry.project_name ?? 'Без проекта'}</span>
                    </span>
                  </td>
                  <td className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {entry.source === 'manual' ? 'вручную' : 'таймер'}
                  </td>
                  <td className="tabular text-right text-[12px] font-medium">
                    {formatDuration(entry.duration_seconds)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <PomodoroDialog open={pomodoroOpen} onOpenChange={setPomodoroOpen} />
      <TaskNotesDialog
        open={notesTask !== null}
        onOpenChange={(open) => {
          if (!open) setNotesTask(null)
        }}
        task={notesTask}
      />
    </div>
  )
}
