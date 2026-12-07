import { useMemo, useState } from 'react'
import { addDays, addWeeks, startOfWeek } from 'date-fns'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Link2,
  Pencil,
  Plus,
  Repeat2,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import type { Habit } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { cn, formatShortDay, localDayKey, plural } from '@/lib/utils'
import { PageHeader } from '@/components/PageHeader'
import { KpiCard } from '@/components/KpiCard'
import { EmptyState } from '@/components/EmptyState'
import { HabitDialog } from '@/components/HabitDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

const habitStreak = (habit: Habit): number => {
  const completed = new Set(habit.completed_days)
  const cursor = new Date()
  cursor.setHours(0, 0, 0, 0)
  if (!completed.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (completed.has(localDayKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

const longestHabitStreak = (habit: Habit): number => {
  const days = [...new Set(habit.completed_days)].sort()
  let best = 0
  let current = 0
  let previous: number | null = null
  for (const day of days) {
    const time = new Date(`${day}T00:00:00Z`).getTime()
    if (previous !== null && time - previous === 86_400_000) current += 1
    else current = 1
    best = Math.max(best, current)
    previous = time
  }
  return best
}

const lastNDays = (count: number): string[] => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(today)
    day.setDate(day.getDate() - (count - 1 - index))
    return localDayKey(day)
  })
}

export const HabitsPage = (): React.JSX.Element => {
  const habits = useAppStore((state) => state.habits)
  const skills = useAppStore((state) => state.skills)
  const settings = useAppStore((state) => state.settings)
  const toggleHabitDay = useAppStore((state) => state.toggleHabitDay)
  const removeHabit = useAppStore((state) => state.removeHabit)
  const [weekAnchor, setWeekAnchor] = useState(() => new Date())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Habit | null>(null)

  const weekStartsOn = settings?.weekStartsOn ?? 1
  const weekStart = startOfWeek(weekAnchor, { weekStartsOn })
  const weekStartKey = localDayKey(weekStart)
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStartKey],
  )
  const today = localDayKey(new Date())
  const currentWeek = localDayKey(startOfWeek(new Date(), { weekStartsOn })) === weekStartKey
  const skillById = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills])

  const stats = useMemo(() => {
    const completedToday = habits.filter((habit) => habit.completed_days.includes(today)).length
    const bestStreak = habits.reduce((best, habit) => Math.max(best, longestHabitStreak(habit)), 0)
    const window = lastNDays(30)
    const windowSet = new Set(window)
    const marks = habits.reduce(
      (sum, habit) =>
        sum + habit.completed_days.filter((day) => windowSet.has(day)).length,
      0,
    )
    const possible = Math.max(1, habits.length * window.length)
    return {
      completedToday,
      bestStreak,
      marks,
      completion: Math.round((marks / possible) * 100),
    }
  }, [habits, today])

  const openCreate = (): void => {
    setEditing(null)
    setDialogOpen(true)
  }

  const openEdit = (habit: Habit): void => {
    setEditing(habit)
    setDialogOpen(true)
  }

  const remove = async (habit: Habit): Promise<void> => {
    if (!window.confirm(`Удалить привычку «${habit.name}» и всю её историю?`)) return
    await removeHabit(habit.id)
  }

  return (
    <div>
      <PageHeader
        title="Привычки"
        description="Ежедневные отметки, серии и прогресс — без лишней рутины."
        action={
          <Button onClick={openCreate}>
            <Plus />
            Новая привычка
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <KpiCard
          label="Сегодня"
          value={habits.length ? `${stats.completedToday} / ${habits.length}` : '0'}
          hint={
            habits.length
              ? `${Math.round((stats.completedToday / habits.length) * 100)}% дневного плана`
              : 'Добавьте первую привычку'
          }
          icon={<Check />}
        />
        <KpiCard
          label="Лучшая серия"
          value={String(stats.bestStreak)}
          hint={`${plural(stats.bestStreak, 'день', 'дня', 'дней')} подряд`}
          icon={<Flame />}
        />
        <KpiCard
          label="За 30 дней"
          value={`${stats.completion}%`}
          hint={`${stats.marks} ${plural(stats.marks, 'отметка', 'отметки', 'отметок')}`}
          icon={<TrendingUp />}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5">
          <div>
            <div className="text-[14px] font-semibold">Неделя</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {formatShortDay(days[0])} — {formatShortDay(days[6])}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Предыдущая неделя"
              onClick={() => setWeekAnchor(addWeeks(weekAnchor, -1))}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={currentWeek}
              onClick={() => setWeekAnchor(new Date())}
            >
              Текущая неделя
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Следующая неделя"
              onClick={() => setWeekAnchor(addWeeks(weekAnchor, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        {habits.length === 0 ? (
          <EmptyState
            className="m-4 border-0"
            icon={<Repeat2 className="size-8" />}
            title="Пока нет привычек"
            description="Создайте первую привычку и отмечайте выполнение каждый день. Серии и прогресс посчитаются сами."
            action={
              <Button onClick={openCreate}>
                <Plus />
                Добавить привычку
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse">
              <thead>
                <tr className="border-b border-border/60 bg-surface/50">
                  <th className="w-[260px] px-4 py-2.5 text-left text-[11px] font-medium text-muted-foreground">
                    Привычка
                  </th>
                  {days.map((day) => {
                    const key = localDayKey(day)
                    return (
                      <th key={key} className="w-[54px] px-1 py-2.5 text-center">
                        <div
                          className={cn(
                            'text-[10px] uppercase tracking-wide',
                            key === today ? 'font-semibold text-foreground' : 'text-muted-foreground',
                          )}
                        >
                          {new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })
                            .format(day)
                            .replace('.', '')}
                        </div>
                        <div
                          className={cn(
                            'mx-auto mt-1 flex size-6 items-center justify-center rounded-full text-[11px] tabular',
                            key === today
                              ? 'bg-foreground font-semibold text-background'
                              : 'text-muted-foreground',
                          )}
                        >
                          {day.getDate()}
                        </div>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {habits.map((habit) => {
                  const streak = habitStreak(habit)
                  const linkedSkill = habit.skillId ? skillById.get(habit.skillId) : undefined
                  const weekDone = days.filter((day) =>
                    habit.completed_days.includes(localDayKey(day)),
                  ).length
                  return (
                    <tr key={habit.id} className="group border-b border-border/50 last:border-b-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: habit.color }}
                          />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => openEdit(habit)}
                              className="block w-full truncate text-left text-[13px] font-medium hover:underline"
                              title={habit.name}
                            >
                              {habit.name}
                            </button>
                            {linkedSkill && (
                              <div
                                className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground"
                                title={`Связанный навык: ${linkedSkill.name}`}
                              >
                                <Link2
                                  className="size-3 shrink-0"
                                  style={{ color: linkedSkill.color }}
                                />
                                <span className="truncate">{linkedSkill.name}</span>
                              </div>
                            )}
                          </div>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {weekDone}/{habit.target_per_week}
                          </span>
                          <span
                            className={cn(
                              'flex shrink-0 items-center gap-0.5 text-[10px]',
                              streak > 0 ? 'text-warning' : 'text-muted-foreground/50',
                            )}
                            title={`Текущая серия: ${streak} ${plural(streak, 'день', 'дня', 'дней')}`}
                          >
                            <Flame className="size-3" />
                            {streak}
                          </span>
                          <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100">
                            <button
                              type="button"
                              aria-label={`Изменить привычку ${habit.name}`}
                              title="Изменить"
                              onClick={() => openEdit(habit)}
                              className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                            >
                              <Pencil className="size-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Удалить привычку ${habit.name}`}
                              title="Удалить"
                              onClick={() => void remove(habit)}
                              className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </div>
                      </td>
                      {days.map((day) => {
                        const key = localDayKey(day)
                        const completed = habit.completed_days.includes(key)
                        const future = key > today
                        return (
                          <td key={key} className="px-1 py-3 text-center">
                            <button
                              type="button"
                              disabled={future}
                              aria-pressed={completed}
                              aria-label={`${habit.name}, ${formatShortDay(day)}${completed ? ': выполнено' : ''}`}
                              onClick={() => void toggleHabitDay(habit.id, key)}
                              className={cn(
                                'mx-auto flex size-8 items-center justify-center rounded-full border transition-all',
                                completed
                                  ? 'border-transparent text-white shadow-sm'
                                  : 'border-border hover:border-foreground/30 hover:bg-secondary',
                                future && 'cursor-not-allowed opacity-25 hover:bg-transparent',
                                key === today && !completed && 'ring-1 ring-foreground/25',
                              )}
                              style={
                                completed ? { backgroundColor: habit.color } : undefined
                              }
                            >
                              {completed ? (
                                <Check className="size-4" />
                              ) : (
                                <span className="size-1.5 rounded-full bg-muted-foreground/30" />
                              )}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {habits.length > 0 && (
        <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
          <Target className="size-3.5" />
          Нажмите на круг, чтобы отметить день. Будущие дни отметить нельзя.
        </div>
      )}

      <HabitDialog open={dialogOpen} onOpenChange={setDialogOpen} habit={editing} />
    </div>
  )
}
