import { useEffect, useMemo, useState } from 'react'
import { Coffee, Flame, TimerReset } from 'lucide-react'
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
import { cn } from '@/lib/utils'

const presets = [
  { label: 'Классика', work: 25, rest: 5, long: 15, cycles: 4 },
  { label: 'Глубокая работа', work: 50, rest: 10, long: 20, cycles: 4 },
  { label: 'Спринт', work: 15, rest: 3, long: 10, cycles: 4 },
  { label: 'Марафон', work: 90, rest: 15, long: 30, cycles: 2 },
]

export const PomodoroDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element => {
  const tasks = useAppStore((state) => state.tasks)
  const timer = useAppStore((state) => state.timer)
  const pomodoro = useAppStore((state) => state.pomodoro)
  const startPomodoro = useAppStore((state) => state.startPomodoro)
  const setPage = useAppStore((state) => state.setPage)

  const [taskId, setTaskId] = useState('')
  const [work, setWork] = useState('25')
  const [rest, setRest] = useState('5')
  const [long, setLong] = useState('15')
  const [cycles, setCycles] = useState('4')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const initial =
      timer?.task_id ??
      tasks.find((task) => task.status === 'in_progress')?.id ??
      tasks.find((task) => task.status !== 'done')?.id ??
      ''
    setTaskId(initial)
    if (pomodoro) {
      setWork(String(pomodoro.config.workMinutes))
      setRest(String(pomodoro.config.breakMinutes))
      setLong(String(pomodoro.config.longBreakMinutes))
      setCycles(String(pomodoro.config.cyclesBeforeLongBreak))
    }
  }, [open])

  const selectedTask = useMemo(
    () => tasks.find((task) => task.id === taskId) ?? null,
    [tasks, taskId],
  )

  const applyPreset = (preset: (typeof presets)[number]): void => {
    setWork(String(preset.work))
    setRest(String(preset.rest))
    setLong(String(preset.long))
    setCycles(String(preset.cycles))
  }

  const start = async (): Promise<void> => {
    if (!taskId || busy) return
    setBusy(true)
    const ok = await startPomodoro(taskId, {
      workMinutes: Number(work),
      breakMinutes: Number(rest),
      longBreakMinutes: Number(long),
      cyclesBeforeLongBreak: Number(cycles),
    })
    setBusy(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TimerReset className="size-4 text-primary" />
            Помодоро-фокус
          </DialogTitle>
          <DialogDescription>
            Работа и перерывы по расписанию. На перерыве таймер автоматически встаёт на паузу,
            после — продолжает учёт.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Задача</label>
            {tasks.length > 0 ? (
              <NativeSelect value={taskId} onChange={(event) => setTaskId(event.target.value)}>
                <option value="">Выберите задачу</option>
                {tasks
                  .filter((task) => task.status !== 'done')
                  .map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))}
              </NativeSelect>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                <span>Сначала создайте задачу.</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onOpenChange(false)
                    setPage('tasks')
                  }}
                >
                  К задачам
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[11px] transition-colors',
                  work === String(preset.work) && rest === String(preset.rest)
                    ? 'border-primary/40 bg-primary/15 text-primary'
                    : 'border-border text-muted-foreground hover:bg-[rgb(var(--tint-rgb)_/_0.05)] hover:text-foreground',
                )}
              >
                {preset.label} {preset.work}/{preset.rest}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Flame className="size-3" />
                Фокус, минут
              </label>
              <Input
                type="number"
                min={1}
                max={180}
                value={work}
                onChange={(event) => setWork(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Coffee className="size-3" />
                Перерыв, минут
              </label>
              <Input
                type="number"
                min={1}
                max={60}
                value={rest}
                onChange={(event) => setRest(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Длинный перерыв, минут
              </label>
              <Input
                type="number"
                min={1}
                max={120}
                value={long}
                onChange={(event) => setLong(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Циклов до длинного перерыва
              </label>
              <Input
                type="number"
                min={1}
                max={12}
                value={cycles}
                onChange={(event) => setCycles(event.target.value)}
              />
            </div>
          </div>

          <div className="rounded-lg border border-border/60 bg-background/40 p-3 text-[11px] text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>Сценарий</span>
              <span className="font-medium text-foreground">
                {work} мин фокус → {rest} мин перерыв
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>Длинный перерыв</span>
              <span className="font-medium text-foreground">
                {long} мин каждые {cycles} цикла
              </span>
            </div>
            {selectedTask && (
              <div className="mt-1 flex items-center justify-between">
                <span>Задача</span>
                <span className="max-w-[260px] truncate font-medium text-foreground">
                  {selectedTask.title}
                </span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button disabled={!taskId || busy} onClick={() => void start()}>
            <Flame />
            {pomodoro?.active ? 'Перезапустить фокус' : 'Начать фокус'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
