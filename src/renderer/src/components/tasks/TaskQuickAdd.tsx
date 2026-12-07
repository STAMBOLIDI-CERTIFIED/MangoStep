import { useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { parseQuickTask } from '@/lib/nl'
import { cn, formatEstimate, priorityLabel, priorityTone } from '@/lib/utils'
import { Input } from '@/components/ui/input'

export const TaskQuickAdd = (): React.JSX.Element => {
  const projects = useAppStore((state) => state.projects)
  const createTask = useAppStore((state) => state.createTask)
  const setNotice = useAppStore((state) => state.setNotice)
  const setError = useAppStore((state) => state.setError)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  const parsed = useMemo(() => parseQuickTask(value, projects), [value, projects])
  const hasMeta =
    parsed.projectId !== null || parsed.priority !== null || parsed.estimateMinutes !== null

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!value.trim() || busy) return
    if (!parsed.title) {
      setError('Добавьте название задачи')
      return
    }
    setBusy(true)
    const task = await createTask({
      title: parsed.title,
      projectId: parsed.projectId,
      priority: parsed.priority ?? 3,
      estimateMinutes: parsed.estimateMinutes,
    })
    setBusy(false)
    if (task) {
      setValue('')
      setNotice(`Задача создана: ${task.title}`)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="rounded-lg border border-border/70 bg-card p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="relative">
        <Sparkles className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value}
          disabled={busy}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Новая задача: подготовить отчёт #Работа !2 ~90м"
          className="h-11 pl-9 pr-20"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground">
          Enter
        </span>
      </div>
      {hasMeta && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
          <span className="opacity-60">Распознано:</span>
          {parsed.projectName && (
            <span className="rounded-full bg-secondary px-2 py-0.5">
              #{parsed.projectName}
            </span>
          )}
          {parsed.priority !== null && (
            <span
              className={cn(
                'rounded-full bg-secondary px-2 py-0.5',
                priorityTone(parsed.priority),
              )}
            >
              {priorityLabel(parsed.priority)}
            </span>
          )}
          {parsed.estimateMinutes !== null && (
            <span className="rounded-full bg-secondary px-2 py-0.5">
              ≈ {formatEstimate(parsed.estimateMinutes)}
            </span>
          )}
        </div>
      )}
    </form>
  )
}
