import { useEffect, useMemo, useState } from 'react'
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
import { formatDuration } from '@/lib/utils'

const pad = (value: number): string => String(value).padStart(2, '0')

const timeValue = (date: Date): string => `${pad(date.getHours())}:${pad(date.getMinutes())}`
const dateValue = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const ManualEntryDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element => {
  const tasks = useAppStore((state) => state.tasks)
  const addManualEntry = useAppStore((state) => state.addManualEntry)
  const setError = useAppStore((state) => state.setError)

  const [taskId, setTaskId] = useState('')
  const [date, setDate] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [description, setDescription] = useState('')
  const [billable, setBillable] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const now = new Date()
    const startDate = new Date(now.getTime() - 30 * 60_000)
    setTaskId('')
    setDate(dateValue(now))
    setStart(timeValue(startDate))
    setEnd(timeValue(now))
    setDescription('')
    setBillable(false)
  }, [open])

  const startedAt = useMemo(() => new Date(`${date}T${start}:00`), [date, start])
  const endedAt = useMemo(() => new Date(`${date}T${end}:00`), [date, end])
  const duration =
    !Number.isNaN(startedAt.getTime()) &&
    !Number.isNaN(endedAt.getTime()) &&
    endedAt > startedAt
      ? (endedAt.getTime() - startedAt.getTime()) / 1000
      : 0

  const preset = (minutes: number): void => {
    const endDate = new Date(`${date}T${end}:00`)
    if (Number.isNaN(endDate.getTime())) return
    const startDate = new Date(endDate.getTime() - minutes * 60_000)
    setStart(timeValue(startDate))
    if (startDate.getDate() !== endDate.getDate()) setStart('00:00')
  }

  const save = async (): Promise<void> => {
    if (busy) return
    if (!taskId && !description.trim()) {
      setError('Выберите задачу или добавьте описание')
      return
    }
    if (duration <= 0) {
      setError('Время окончания должно быть позже начала')
      return
    }
    setBusy(true)
    const selected = tasks.find((task) => task.id === taskId)
    const ok = await addManualEntry({
      taskId: taskId || null,
      projectId: selected?.project_id ?? null,
      description: description.trim() || undefined,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      billable,
    })
    setBusy(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Добавить запись вручную</DialogTitle>
          <DialogDescription>Для встреч и работы без запущенного таймера.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Задача</label>
            <NativeSelect value={taskId} onChange={(event) => setTaskId(event.target.value)}>
              <option value="">Без задачи</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Описание</label>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={taskId ? 'Необязательно' : 'Например, «Созвон с клиентом»'}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Дата</label>
              <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Начало</label>
              <Input type="time" value={start} onChange={(event) => setStart(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Конец</label>
              <Input type="time" value={end} onChange={(event) => setEnd(event.target.value)} />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex gap-1.5">
              {[15, 30, 60, 90].map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => preset(minutes)}
                  className="rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-[rgb(var(--tint-rgb)_/_0.05)] hover:text-foreground"
                >
                  {minutes} мин
                </button>
              ))}
            </div>
            <div className="text-xs text-muted-foreground">
              Длительность:{' '}
              <span className="tabular font-medium text-foreground">
                {formatDuration(duration)}
              </span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={billable}
              onChange={(event) => setBillable(event.target.checked)}
              className="size-3.5 accent-primary"
            />
            Биллируемая запись
          </label>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button disabled={busy || duration <= 0} onClick={() => void save()}>
            Добавить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
