import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const palette = ['#5B7CFF', '#3DD68C', '#F5A524', '#F45B69', '#A78BFA', '#22D3EE']

const taskLabel = (count: number): string => {
  if (count === 0) return 'нет задач'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return `${count} задача`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${count} задачи`
  return `${count} задач`
}

export const ProjectsDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element => {
  const projects = useAppStore((state) => state.projects)
  const createProject = useAppStore((state) => state.createProject)
  const removeProject = useAppStore((state) => state.removeProject)

  const [name, setName] = useState('')
  const [color, setColor] = useState(palette[0])
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName('')
    setColor(palette[0])
    setConfirmId(null)
    setBusy(false)
  }, [open])

  const save = async (): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    const project = await createProject({ name: name.trim(), color })
    setBusy(false)
    if (project) setName('')
  }

  const confirmDelete = async (id: string): Promise<void> => {
    if (busy) return
    setBusy(true)
    const removed = await removeProject(id)
    setBusy(false)
    if (removed) setConfirmId(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border/70 px-5 py-4 pr-12">
          <DialogTitle>Проекты</DialogTitle>
          <DialogDescription>
            Проекты группируют задачи и отчёты. Удаление не трогает сами задачи и записи времени.
          </DialogDescription>
        </DialogHeader>

        <div className="border-b border-border/70 bg-surface/30 px-5 py-4">
          <label className="text-xs font-medium text-muted-foreground">Новый проект</label>
          <div className="mt-2 flex gap-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void save()
              }}
              placeholder="Например, «Клиентские проекты»"
              className="h-9 flex-1"
            />
            <Button size="sm" className="h-9" disabled={!name.trim() || busy} onClick={() => void save()}>
              <Plus />
              Создать
            </Button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">Цвет</span>
            <div className="flex gap-1.5">
              {palette.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setColor(value)}
                  className={cn(
                    'size-5 rounded-full border-2 transition-transform',
                    color === value ? 'scale-110 border-[rgb(var(--tint-rgb)_/_0.8)]' : 'border-transparent',
                  )}
                  style={{ backgroundColor: value }}
                  aria-label={`Цвет ${value}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="max-h-[320px] overflow-y-auto p-2">
          {projects.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              Пока нет проектов. Создайте первый выше.
            </div>
          ) : (
            <ul className="space-y-1">
              {projects.map((project) => (
                <li key={project.id}>
                  {confirmId === project.id ? (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3.5 py-3">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Удалить «{project.name}»? Задачи и записи времени останутся, но потеряют
                        привязку к проекту.
                      </p>
                      <div className="mt-2.5 flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                          Отмена
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busy}
                          onClick={() => void confirmDelete(project.id)}
                        >
                          Удалить
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="group flex items-center gap-3 rounded-lg px-3.5 py-2.5 transition-colors hover:bg-[rgb(var(--tint-rgb)_/_0.04)]">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: project.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{project.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {taskLabel(project.task_count)}
                        </div>
                      </div>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Удалить проект ${project.name}`}
                        className="text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
                        onClick={() => setConfirmId(project.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="border-t border-border/70 px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Закрыть
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
