import { useState } from 'react'
import {
  Circle,
  CircleDot,
  GripVertical,
  NotebookPen,
  Pencil,
  Play,
} from 'lucide-react'
import type { Task, TaskStatus } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { cn, dueTone, formatDue, formatEstimate, priorityLabel, priorityTone } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { TaskProgress } from '@/components/tasks/TaskProgress'

const columns: { status: TaskStatus; label: string; dot: string }[] = [
  { status: 'backlog', label: 'К выполнению', dot: 'bg-muted-foreground/60' },
  { status: 'in_progress', label: 'В работе', dot: 'bg-primary' },
  { status: 'done', label: 'Готово', dot: 'bg-success' },
]

export const TaskBoard = ({
  tasks,
  activeTaskId,
  onOpen,
  onStart,
  onToggle,
  onNotes,
}: {
  tasks: Task[]
  activeTaskId: string | null
  onOpen: (task: Task) => void
  onStart: (task: Task) => void
  onToggle: (task: Task) => void
  onNotes: (task: Task) => void
}): React.JSX.Element => {
  const updateTask = useAppStore((state) => state.updateTask)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overStatus, setOverStatus] = useState<TaskStatus | null>(null)

  const drop = (status: TaskStatus, id: string): void => {
    setOverStatus(null)
    setDraggingId(null)
    const task = tasks.find((item) => item.id === id)
    if (!task || task.status === status) return
    void updateTask({ id, status })
  }

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {columns.map((column) => {
        const items = tasks
          .filter((task) => task.status === column.status)
          .sort((a, b) => {
            const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY
            const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY
            if (aDue !== bDue) return aDue - bDue
            return a.priority - b.priority
          })
        const totalEstimate = items.reduce(
          (sum, task) => sum + (task.estimate_minutes ?? 0),
          0,
        )
        const over = overStatus === column.status
        return (
          <section
            key={column.status}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setOverStatus(column.status)
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
              setOverStatus((current) => (current === column.status ? null : current))
            }}
            onDrop={(event) => {
              event.preventDefault()
              const id = event.dataTransfer.getData('text/plain') || draggingId
              if (id) drop(column.status, id)
            }}
            className={cn(
              'flex flex-col rounded-lg border bg-surface/20 p-2 transition-colors',
              over ? 'border-primary/60 bg-primary/[0.04]' : 'border-border/60',
            )}
          >
            <div className="flex items-center gap-2 px-2 py-1.5">
              <span className={cn('size-2 rounded-full', column.dot)} />
              <span className="text-xs font-medium">{column.label}</span>
              <span className="rounded-full border border-border/60 px-1.5 text-[10px] tabular text-muted-foreground">
                {items.length}
              </span>
              {totalEstimate > 0 && (
                <span className="ml-auto text-[10px] tabular text-muted-foreground">
                  {formatEstimate(totalEstimate)}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-2 p-0.5">
              {items.map((task) => {
                const done = task.status === 'done'
                const active = activeTaskId === task.id
                return (
                  <article
                    key={task.id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', task.id)
                      event.dataTransfer.effectAllowed = 'move'
                      setDraggingId(task.id)
                    }}
                    onDragEnd={() => {
                      setDraggingId(null)
                      setOverStatus(null)
                    }}
                    className={cn(
                      'group cursor-grab rounded-lg border border-border/60 bg-card p-3 transition-colors hover:border-border active:cursor-grabbing',
                      done && 'opacity-60',
                      draggingId === task.id && 'opacity-40',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        aria-label={done ? 'Вернуть в backlog' : 'Отметить готовой'}
                        onClick={() => onToggle(task)}
                        className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-primary"
                      >
                        {done ? (
                          <CircleDot className="size-4 text-success" />
                        ) : (
                          <Circle className="size-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpen(task)}
                        className={cn(
                          'min-w-0 flex-1 text-left text-sm font-medium leading-snug transition-colors hover:text-primary',
                          done && 'line-through',
                        )}
                      >
                        {task.title}
                      </button>
                      <GripVertical className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/40" />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: task.project_color ?? '#5A6270' }}
                        />
                        {task.project_name ?? 'Без проекта'}
                      </span>
                      <span className={priorityTone(task.priority)}>
                        {priorityLabel(task.priority)}
                      </span>
                      {task.due_at && (
                        <span className={dueTone(task.due_at)}>{formatDue(task.due_at)}</span>
                      )}
                      {task.note_md?.trim() && (
                        <span className="flex items-center gap-1 text-primary/80">
                          <NotebookPen className="size-3" />
                          заметки
                        </span>
                      )}
                      {active && (
                        <span className="rounded-full bg-primary/15 px-1.5 text-[10px] text-primary">
                          таймер идёт
                        </span>
                      )}
                    </div>

                    {task.tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {task.tags.map((tag) => (
                          <span
                            key={tag.id}
                            className="rounded-full border border-border/60 px-1.5 text-[10px] text-muted-foreground"
                          >
                            {tag.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <TaskProgress task={task} className="mt-2.5" />

                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px] tabular text-muted-foreground">
                        {formatEstimate(task.estimate_minutes)}
                      </span>
                      <div className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                        {!done && !active && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Запустить таймер"
                            onClick={() => onStart(task)}
                          >
                            <Play />
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Заметки"
                          className={cn(task.note_md?.trim() && 'text-primary')}
                          onClick={() => onNotes(task)}
                        >
                          <NotebookPen />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Редактировать"
                          onClick={() => onOpen(task)}
                        >
                          <Pencil />
                        </Button>
                      </div>
                    </div>
                  </article>
                )
              })}
              {items.length === 0 && (
                <div className="rounded-lg border border-dashed border-border/50 px-3 py-6 text-center text-[11px] text-muted-foreground/60">
                  Перетащите задачу сюда
                </div>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
