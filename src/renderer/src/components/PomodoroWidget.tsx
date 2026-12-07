import { Coffee, FastForward, Flame, Square } from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { useNow } from '@/lib/useNow'
import { formatClock } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const phaseMeta = {
  work: {
    label: 'Фокус',
    hint: 'Таймер идёт. Уберите отвлекающие факторы.',
    color: '#5B7CFF',
    icon: Flame,
  },
  short_break: {
    label: 'Короткий перерыв',
    hint: 'Таймер на паузе. Встаньте, разомнитесь, попейте воды.',
    color: '#3DD68C',
    icon: Coffee,
  },
  long_break: {
    label: 'Длинный перерыв',
    hint: 'Таймер на паузе. Хорошее время, чтобы отойти от экрана.',
    color: '#F5A524',
    icon: Coffee,
  },
  idle: {
    label: 'Помодоро',
    hint: '',
    color: '#5B7CFF',
    icon: Flame,
  },
} as const

const RING_RADIUS = 46
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export const PomodoroWidget = (): React.JSX.Element | null => {
  const pomodoro = useAppStore((state) => state.pomodoro)
  const stopPomodoro = useAppStore((state) => state.stopPomodoro)
  const skipPomodoro = useAppStore((state) => state.skipPomodoro)
  const now = useNow(500, Boolean(pomodoro?.active))

  if (!pomodoro?.active) return null

  const meta = phaseMeta[pomodoro.phase]
  const Icon = meta.icon
  const endsAt = pomodoro.phase_ends_at ? new Date(pomodoro.phase_ends_at).getTime() : 0
  const remaining = endsAt > 0 ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0
  const duration =
    pomodoro.phase_duration_seconds > 0
      ? pomodoro.phase_duration_seconds
      : endsAt > 0 && pomodoro.phase_started_at
        ? Math.max(
            1,
            Math.round(
              (endsAt - new Date(pomodoro.phase_started_at).getTime()) / 1000,
            ),
          )
        : 1
  const progress = Math.min(1, Math.max(0, (duration - remaining) / duration))
  const cycleLength = pomodoro.config.cyclesBeforeLongBreak
  const cycleNumber = (pomodoro.cycle % cycleLength) + 1
  const completedInSet =
    pomodoro.phase === 'long_break' ? cycleLength : pomodoro.cycle % cycleLength

  return (
    <div
      className="relative overflow-hidden rounded-lg border bg-card p-5"
      style={{ borderColor: `${meta.color}55` }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background: `radial-gradient(90% 120% at 0% 0%, ${meta.color}22, transparent 55%)`,
        }}
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="relative size-28 shrink-0">
          <svg viewBox="0 0 108 108" className="size-full -rotate-90">
            <circle
              cx="54"
              cy="54"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              className="text-border"
              strokeWidth="8"
            />
            <circle
              cx="54"
              cy="54"
              r={RING_RADIUS}
              fill="none"
              stroke={meta.color}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
              className="transition-[stroke-dashoffset] duration-500 ease-linear"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="tabular text-xl font-semibold">{formatClock(remaining)}</span>
            <span className="text-[9px] uppercase tracking-wide text-muted-foreground">
              осталось
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="border-transparent"
              style={{ backgroundColor: `${meta.color}1f`, color: meta.color }}
            >
              <Icon className="size-3" />
              {meta.label}
            </Badge>
            <span className="text-[11px] text-muted-foreground">
              {pomodoro.phase === 'work'
                ? `Цикл ${cycleNumber} из ${cycleLength}`
                : `Завершено фокус-сессий: ${pomodoro.cycle}`}
            </span>
          </div>
          <div className="mt-2 truncate text-sm font-medium">
            {pomodoro.task_title ?? 'Текущая задача'}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{meta.hint}</div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void skipPomodoro()}>
              <FastForward />
              {pomodoro.phase === 'work' ? 'Начать перерыв' : 'Вернуться к работе'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => void stopPomodoro()}
            >
              <Square />
              Завершить
            </Button>
            <div className="ml-auto flex items-center gap-1">
              {Array.from({ length: cycleLength }).map((_, index) => (
                <span
                  key={index}
                  className={cn(
                    'size-1.5 rounded-full transition-colors',
                    index < completedInSet ? '' : 'bg-[rgb(var(--tint-rgb)_/_0.1)]',
                  )}
                  style={index < completedInSet ? { backgroundColor: meta.color } : undefined}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
