import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Circle,
  CircleDot,
  Clock3,
  Columns3,
  List,
  ListTodo,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import type { Task, TaskStatus } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { TaskDialog } from '@/components/TaskDialog'
import { TaskNotesDialog } from '@/components/TaskNotesDialog'
import { ProjectsDialog } from '@/components/ProjectsDialog'
import { TaskBoard } from '@/components/tasks/TaskBoard'
import { TaskQuickAdd } from '@/components/tasks/TaskQuickAdd'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {
  cn,
  dueTone,
  formatDue,
  formatDuration,
  formatEstimate,
  plural,
  priorityLabel,
  priorityTone,
} from '@/lib/utils'

const filters: { value: TaskStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'backlog', label: 'Backlog' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'done', label: 'Готово' },
]

const statusOrder: TaskStatus[] = ['backlog', 'in_progress', 'done']

const statusLabel: Record<TaskStatus, string> = {
  backlog: 'К выполнению',
  in_progress: 'В работе',
  done: 'Готово',
}

const statusPill: Record<TaskStatus, string> = {
  backlog: 'bg-secondary text-muted-foreground',
  in_progress: 'bg-primary/10 text-primary',
  done: 'bg-success/10 text-success',
}

const statusDot: Record<TaskStatus, string> = {
  backlog: 'bg-muted-foreground/60',
  in_progress: 'bg-primary',
  done: 'bg-success',
}

const nextStatus: Record<TaskStatus, TaskStatus> = {
  backlog: 'in_progress',
  in_progress: 'done',
  done: 'backlog',
}

const priorityBar = (priority: number): string => {
  if (priority <= 1) return 'bg-destructive'
  if (priority === 2) return 'bg-warning'
  if (priority === 3) return 'bg-primary/60'
  return 'bg-muted-foreground/30'
}

const viewModes: { id: 'list' | 'board'; label: string; icon: typeof List }[] = [
  { id: 'list', label: 'Список', icon: List },
  { id: 'board', label: 'Доска', icon: Columns3 },
]

const TaskRow = ({
  task,
  active,
  onOpen,
  onStart,
  onToggle,
  onStatus,
  onNotes,
}: {
  task: Task
  active: boolean
  onOpen: () => void
  onStart: () => void
  onToggle: () => void
  onStatus: (status: TaskStatus) => void
  onNotes: () => void
}): React.JSX.Element => {
  const removeTask = useAppStore((state) => state.removeTask)
  const done = task.status === 'done'

  return (
    <tr className={cn('group', done && 'text-muted-foreground')}>
      <td className="w-10 pr-0">
        <button
          type="button"
          aria-label={done ? 'Вернуть в backlog' : 'Отметить готовой'}
          onClick={onToggle}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          {done ? <CircleDot className="size-4 text-success" /> : <Circle className="size-4" />}
        </button>
      </td>
      <td className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={cn('h-4 w-0.5 shrink-0 rounded-full', priorityBar(task.priority))}
            aria-hidden
          />
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              'min-w-0 truncate text-left text-[13px] font-medium transition-colors hover:underline',
              done && 'line-through',
            )}
          >
            {task.title}
          </button>
          {active && (
            <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-success">
              <span className="size-1.5 animate-pulse rounded-full bg-success" />
              идёт
            </span>
          )}
        </div>
        {(task.due_at || task.note_md?.trim() || task.tags.length > 0) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-2.5 text-[10px] text-muted-foreground">
            {task.due_at && (
              <span className={cn('flex items-center gap-1', dueTone(task.due_at))}>
                <Clock3 className="size-3" />
                {formatDue(task.due_at)}
              </span>
            )}
            {task.note_md?.trim() && (
              <span className="flex items-center gap-1">
                <NotebookPen className="size-3" />
                заметки
              </span>
            )}
            {task.tags.map((tag) => (
              <span key={tag.id} className="rounded-full bg-secondary px-1.5 py-0.5 text-[9px]">
                {tag.name}
              </span>
            ))}
          </div>
        )}
      </td>
      <td>
        <button
          type="button"
          title="Изменить статус"
          onClick={() => onStatus(nextStatus[task.status])}
          className={cn(
            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium transition-opacity hover:opacity-75',
            statusPill[task.status],
          )}
        >
          <span className={cn('size-1.5 rounded-full', statusDot[task.status])} />
          {statusLabel[task.status]}
        </button>
      </td>
      <td className="max-w-0 truncate text-[12px] text-muted-foreground">
        <span className="flex items-center gap-2">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: task.project_color ?? '#94a3b8' }}
          />
          <span className="truncate">{task.project_name ?? 'Без проекта'}</span>
        </span>
      </td>
      <td className={cn('whitespace-nowrap text-[12px]', priorityTone(task.priority))}>
        {priorityLabel(task.priority)}
      </td>
      <td className="tabular whitespace-nowrap text-right text-[12px] text-muted-foreground">
        {formatEstimate(task.estimate_minutes)}
      </td>
      <td className="tabular whitespace-nowrap text-right text-[12px]">
        {task.tracked_seconds > 0 ? formatDuration(task.tracked_seconds) : '—'}
      </td>
      <td>
        <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          {!done && !active && (
            <Button size="icon-sm" variant="ghost" aria-label="Запустить таймер" onClick={onStart}>
              <Play />
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Заметки"
            title="Markdown-заметки"
            className={cn(task.note_md?.trim() && 'text-foreground')}
            onClick={onNotes}
          >
            <NotebookPen />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Редактировать" onClick={onOpen}>
            <Pencil />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Удалить"
            className="hover:text-destructive"
            onClick={() => {
              if (confirm(`Удалить задачу «${task.title}»?`)) void removeTask(task.id)
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </td>
    </tr>
  )
}

export const TasksPage = (): React.JSX.Element => {
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const timer = useAppStore((state) => state.timer)
  const startTimer = useAppStore((state) => state.startTimer)
  const toggleTask = useAppStore((state) => state.toggleTask)
  const updateTask = useAppStore((state) => state.updateTask)
  const setPage = useAppStore((state) => state.setPage)

  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all')
  const [projectFilter, setProjectFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'list' | 'board'>('list')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [notesTask, setNotesTask] = useState<Task | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tasks.filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) return false
      if (projectFilter === 'none' && task.project_id) return false
      if (projectFilter !== 'all' && projectFilter !== 'none' && task.project_id !== projectFilter) {
        return false
      }
      if (needle) {
        const haystack = `${task.title} ${task.notes ?? ''} ${task.note_md ?? ''} ${task.tags
          .map((tag) => tag.name)
          .join(' ')}`
        if (!haystack.toLowerCase().includes(needle)) return false
      }
      return true
    })
  }, [tasks, statusFilter, projectFilter, query])

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) => {
        const order = statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status)
        if (order !== 0) return order
        const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY
        const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY
        if (aDue !== bDue) return aDue - bDue
        return a.priority - b.priority
      }),
    [filtered],
  )

  const counts = useMemo(
    () => ({
      all: tasks.length,
      backlog: tasks.filter((task) => task.status === 'backlog').length,
      in_progress: tasks.filter((task) => task.status === 'in_progress').length,
      done: tasks.filter((task) => task.status === 'done').length,
    }),
    [tasks],
  )

  const summary = useMemo(
    () => ({
      total: filtered.length,
      estimate: filtered.reduce((sum, task) => sum + (task.estimate_minutes ?? 0), 0),
      tracked: filtered.reduce((sum, task) => sum + task.tracked_seconds, 0),
    }),
    [filtered],
  )

  const openCreate = (): void => {
    setEditing(null)
    setDialogOpen(true)
  }

  const openEdit = (task: Task): void => {
    setEditing(task)
    setDialogOpen(true)
  }

  const start = async (task: Task): Promise<void> => {
    await startTimer(task.id)
    setPage('overview')
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      const key = event.key.toLowerCase()
      if (key === 'n') {
        event.preventDefault()
        openCreate()
      } else if (key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (key === 'b') {
        setView('board')
      } else if (key === 'l') {
        setView('list')
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Задачи"
        description="Быстрый ввод, доска со статусами, оценки и учтённое время."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setProjectsOpen(true)}>
              <Plus />
              Проекты
            </Button>
            <Button onClick={openCreate}>
              <Plus />
              Новая задача
            </Button>
          </div>
        }
      />

      <TaskQuickAdd />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setStatusFilter(filter.value)}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] transition-colors',
                statusFilter === filter.value
                  ? 'bg-foreground font-medium text-background'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              {filter.label}
              <span className="text-[10px] opacity-60">{counts[filter.value]}</span>
            </button>
          ))}
        </div>
        <div className="flex rounded-lg border border-border bg-card p-1">
          {viewModes.map((mode) => {
            const Icon = mode.icon
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setView(mode.id)}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] transition-colors',
                  view === mode.id
                    ? 'bg-secondary font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" />
                {mode.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по задачам и тегам"
            className="pl-9"
          />
        </div>
        <NativeSelect
          value={projectFilter}
          onChange={(event) => setProjectFilter(event.target.value)}
          className="w-full lg:w-48"
        >
          <option value="all">Все проекты</option>
          <option value="none">Без проекта</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ListTodo className="size-8" />}
          title={tasks.length === 0 ? 'Пока нет задач' : 'Ничего не найдено'}
          description={
            tasks.length === 0
              ? 'Начните с быстрого ввода выше — можно сразу указать проект, приоритет и оценку.'
              : 'Попробуйте изменить фильтры или поисковый запрос.'
          }
          action={
            tasks.length === 0 ? (
              <Button onClick={openCreate}>
                <Plus />
                Создать задачу
              </Button>
            ) : undefined
          }
        />
      ) : view === 'board' ? (
        <TaskBoard
          tasks={filtered}
          activeTaskId={timer?.task_id ?? null}
          onOpen={openEdit}
          onStart={(task) => void start(task)}
          onToggle={(task) => void toggleTask(task.id)}
          onNotes={setNotesTask}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
            <h2 className="text-[15px] font-semibold">Список задач</h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span>{summary.total} {plural(summary.total, 'задача', 'задачи', 'задач')}</span>
              <span>оценка {formatEstimate(summary.estimate)}</span>
              <span>учтено {formatDuration(summary.tracked)}</span>
            </div>
          </div>
          <table className="crm-table min-w-[960px] table-fixed">
            <thead>
              <tr>
                <th className="w-10" />
                <th>Задача</th>
                <th className="w-[132px]">Статус</th>
                <th className="w-[168px]">Проект</th>
                <th className="w-[104px]">Приоритет</th>
                <th className="w-[88px] text-right">Оценка</th>
                <th className="w-[102px] text-right">Учтено</th>
                <th className="w-[108px]" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  active={timer?.task_id === task.id}
                  onOpen={() => openEdit(task)}
                  onStart={() => void start(task)}
                  onToggle={() => void toggleTask(task.id)}
                  onStatus={(status) => void updateTask({ id: task.id, status })}
                  onNotes={() => setNotesTask(task)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TaskDialog open={dialogOpen} onOpenChange={setDialogOpen} task={editing} />
      <TaskNotesDialog
        open={notesTask !== null}
        onOpenChange={(open) => {
          if (!open) setNotesTask(null)
        }}
        task={notesTask}
      />
      <ProjectsDialog open={projectsOpen} onOpenChange={setProjectsOpen} />
    </div>
  )
}
