import { useEffect } from 'react'
import { Coffee, Flame, LayoutGrid, Minus, Search, Square, X } from 'lucide-react'
import { timerElapsedSeconds } from '@shared/time'
import { useAppStore } from '@/stores/useAppStore'
import { formatClock } from '@/lib/utils'
import { useNow } from '@/lib/useNow'
import { ElapsedClock } from '@/components/ElapsedClock'
import { cn } from '@/lib/utils'

const pageTitles: Record<string, string> = {
  overview: 'Обзор',
  time: 'Записи',
  tasks: 'Задачи',
  projects: 'Проекты',
  calendar: 'Календарь',
  reports: 'Отчёты',
  notes: 'Заметки',
  habits: 'Привычки',
  settings: 'Настройки',
}

export const TitleBar = (): React.JSX.Element => {
  const page = useAppStore((state) => state.page)
  const info = useAppStore((state) => state.info)
  const timer = useAppStore((state) => state.timer)
  const pomodoro = useAppStore((state) => state.pomodoro)
  const setCommandOpen = useAppStore((state) => state.setCommandOpen)
  const isMac = info?.platform === 'darwin'
  const needsTick = Boolean(timer?.segment_started_at) || Boolean(pomodoro?.active)
  const now = useNow(1000, needsTick)
  const elapsed = timer ? timerElapsedSeconds(timer, now) : 0
  const pomodoroRemaining =
    pomodoro?.active && pomodoro.phase_ends_at
      ? Math.max(0, Math.ceil((new Date(pomodoro.phase_ends_at).getTime() - now) / 1000))
      : 0

  useEffect(() => {
    document.title = timer?.task_id
      ? `${formatClock(elapsed)} · ${timer.task_title ?? 'MangoStep'} — MangoStep`
      : 'MangoStep'
  }, [timer?.task_id, timer?.task_title, elapsed])

  return (
    <header
      className={cn(
        'drag relative z-20 flex h-12 shrink-0 items-center border-b border-border/60 bg-card',
        isMac ? 'pl-[80px] pr-3' : 'pl-4 pr-0',
      )}
    >
      <div className="flex min-w-0 items-center gap-2 text-[12px]">
        <LayoutGrid className="size-4 text-muted-foreground" />
        <span className="hidden text-muted-foreground sm:inline">Рабочее пространство</span>
        <span className="text-border">/</span>
        <span className="truncate font-medium text-foreground">{pageTitles[page]}</span>
      </div>

      {timer?.task_id && (
        <div className="no-drag ml-4 flex h-8 items-center gap-2 rounded-lg border border-border bg-secondary/60 px-2.5">
          <span
            className={cn(
              'size-1.5 rounded-full',
              timer.segment_started_at ? 'animate-pulse bg-success' : 'bg-warning',
            )}
          />
          <ElapsedClock
            timer={timer}
            className="tabular text-[11px] font-semibold text-foreground"
          />
          <span className="max-w-[200px] truncate text-[11px] text-muted-foreground">
            {timer.task_title}
          </span>
        </div>
      )}

      {pomodoro?.active && (
        <div className="no-drag ml-2 flex h-8 items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2.5">
          {pomodoro.phase === 'work' ? (
            <Flame className="size-3 text-foreground" />
          ) : (
            <Coffee className="size-3 text-success" />
          )}
          <span className="text-[11px] text-muted-foreground">
            {pomodoro.phase === 'work' ? 'Фокус' : 'Перерыв'}
          </span>
          <span className="tabular text-[11px] font-medium">{formatClock(pomodoroRemaining)}</span>
        </div>
      )}

      <div className="no-drag ml-auto flex h-full items-center">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="mr-2 flex h-9 w-[260px] items-center gap-2 rounded-lg border border-border bg-background/60 px-3 text-[12px] text-muted-foreground transition-colors hover:border-input hover:text-foreground"
          title="Открыть командную палитру"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Поиск или команда…</span>
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[9px]">
            ⌘K
          </kbd>
        </button>
        {!isMac && (
          <>
            <button
              type="button"
              aria-label="Свернуть"
              className="flex h-12 w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              onClick={() => void window.timetrack.app.minimize()}
            >
              <Minus className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Развернуть"
              className="flex h-12 w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              onClick={() => void window.timetrack.app.maximize()}
            >
              <Square className="size-3" />
            </button>
            <button
              type="button"
              aria-label="Закрыть"
              className="flex h-12 w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-destructive hover:text-white"
              onClick={() => void window.timetrack.app.close()}
            >
              <X className="size-4" />
            </button>
          </>
        )}
      </div>
    </header>
  )
}
