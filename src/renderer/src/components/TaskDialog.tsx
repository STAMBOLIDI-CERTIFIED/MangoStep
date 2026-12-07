import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import type { Task, TaskStatus } from '@shared/types'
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
import { cn, toDateTimeLocal } from '@/lib/utils'

const statuses: { value: TaskStatus; label: string }[] = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'done', label: 'Готово' },
]

export const TaskDialog = ({
  open,
  onOpenChange,
  task,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  task: Task | null
}): React.JSX.Element => {
  const projects = useAppStore((state) => state.projects)
  const tags = useAppStore((state) => state.tags)
  const createTask = useAppStore((state) => state.createTask)
  const updateTask = useAppStore((state) => state.updateTask)
  const createTag = useAppStore((state) => state.createTag)
  const setError = useAppStore((state) => state.setError)

  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('')
  const [estimate, setEstimate] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState('3')
  const [status, setStatus] = useState<TaskStatus>('backlog')
  const [notes, setNotes] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [newTag, setNewTag] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(task?.title ?? '')
    setProjectId(task?.project_id ?? '')
    setEstimate(task?.estimate_minutes != null ? String(task.estimate_minutes) : '')
    setDue(task?.due_at ? toDateTimeLocal(new Date(task.due_at)) : '')
    setPriority(String(task?.priority ?? 3))
    setStatus(task?.status ?? 'backlog')
    setNotes(task?.notes ?? '')
    setSelectedTags(task?.tags.map((tag) => tag.id) ?? [])
    setNewTag('')
  }, [open, task])

  const toggleTag = (id: string): void => {
    setSelectedTags((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    )
  }

  const addTag = async (): Promise<void> => {
    const name = newTag.trim()
    if (!name) return
    const tag = await createTag(name)
    if (tag) {
      setSelectedTags((current) => (current.includes(tag.id) ? current : [...current, tag.id]))
      setNewTag('')
    }
  }

  const save = async (): Promise<void> => {
    if (!title.trim() || busy) return
    setBusy(true)
    const estimateValue = estimate.trim() === '' ? null : Number(estimate)
    if (estimateValue !== null && (!Number.isFinite(estimateValue) || estimateValue < 0)) {
      setError('Оценка должна быть неотрицательным числом минут')
      setBusy(false)
      return
    }

    const payload = {
      title: title.trim(),
      projectId: projectId || null,
      estimateMinutes: estimateValue === null ? null : Math.round(estimateValue),
      priority: Number(priority),
      dueAt: due ? new Date(due).toISOString() : null,
      notes: notes.trim() ? notes.trim() : null,
      tagIds: selectedTags,
    }

    const saved = task
      ? await updateTask({ ...payload, id: task.id, status })
      : await createTask(payload)

    setBusy(false)
    if (saved) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{task ? 'Редактировать задачу' : 'Новая задача'}</DialogTitle>
          <DialogDescription>
            Оценка помогает сравнивать план и факт в спринтах.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Название</label>
            <Input
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) void save()
              }}
              placeholder="Например, «Подготовить релиз»"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Проект</label>
              <NativeSelect
                value={projectId}
                onChange={(event) => setProjectId(event.target.value)}
              >
                <option value="">Без проекта</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Оценка, минут
              </label>
              <Input
                type="number"
                min={0}
                value={estimate}
                onChange={(event) => setEstimate(event.target.value)}
                placeholder="60"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Дедлайн</label>
            <div className="flex items-center gap-2">
              <input
                type="datetime-local"
                value={due}
                onChange={(event) => setDue(event.target.value)}
                className="h-9 flex-1 rounded-lg border border-input bg-background/60 px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {due && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setDue('')}>
                  Убрать
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Приоритет</label>
              <NativeSelect value={priority} onChange={(event) => setPriority(event.target.value)}>
                <option value="1">Критический</option>
                <option value="2">Высокий</option>
                <option value="3">Обычный</option>
                <option value="4">Низкий</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Статус</label>
              <NativeSelect
                value={status}
                onChange={(event) => setStatus(event.target.value as TaskStatus)}
              >
                {statuses.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Краткое описание
            </label>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Короткий контекст, ссылки, критерии готовности"
              className="min-h-[80px] w-full resize-none rounded-lg border border-input bg-background/60 px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p className="text-[11px] text-muted-foreground/70">
              Полные Markdown-заметки — иконка блокнота в списке задач.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Теги</label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={cn(
                    'rounded-md border px-2 py-1 text-[11px] transition-colors',
                    selectedTags.includes(tag.id)
                      ? 'border-primary/40 bg-primary/15 text-primary'
                      : 'border-border text-muted-foreground hover:bg-[rgb(var(--tint-rgb)_/_0.05)]',
                  )}
                >
                  {tag.name}
                </button>
              ))}
              {tags.length === 0 && (
                <span className="text-[11px] text-muted-foreground">Пока нет тегов</span>
              )}
            </div>
            <div className="flex gap-2">
              <Input
                value={newTag}
                onChange={(event) => setNewTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void addTag()
                  }
                }}
                placeholder="Новый тег"
                className="h-8 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!newTag.trim()}
                onClick={() => void addTag()}
              >
                <Plus />
                Добавить
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button disabled={!title.trim() || busy} onClick={() => void save()}>
            {task ? 'Сохранить' : 'Создать задачу'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
