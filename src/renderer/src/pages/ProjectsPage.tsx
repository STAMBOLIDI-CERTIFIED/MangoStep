import { useMemo, useState } from 'react'
import { Clock3, FolderKanban, ListTodo, Plus, Settings2 } from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { KpiCard } from '@/components/KpiCard'
import { ProjectsDialog } from '@/components/ProjectsDialog'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { formatDuration } from '@/lib/utils'

export const ProjectsPage = (): React.JSX.Element => {
  const projects = useAppStore((state) => state.projects)
  const byProject = useAppStore((state) => state.byProject)
  const daily = useAppStore((state) => state.daily)
  const [open, setOpen] = useState(false)

  const totals = useMemo(
    () => new Map(byProject.map((row) => [row.name, row.seconds])),
    [byProject],
  )
  const totalSeconds = useMemo(
    () => byProject.reduce((sum, row) => sum + row.seconds, 0),
    [byProject],
  )
  const totalTasks = useMemo(
    () => projects.reduce((sum, project) => sum + project.task_count, 0),
    [projects],
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Проекты"
        description="Группировка задач и учтённого времени. Удаление проекта не удаляет задачи."
        action={
          <>
            <Button variant="outline" onClick={() => setOpen(true)}>
              <Settings2 />
              Управление
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus />
              Новый проект
            </Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <KpiCard
          label="Всего проектов"
          value={String(projects.length)}
          hint="активных проектов"
          icon={<FolderKanban />}
        />
        <KpiCard
          label="Задач в проектах"
          value={String(totalTasks)}
          hint="всего задач"
          icon={<ListTodo />}
        />
        <KpiCard
          label="Учтено за 30 дней"
          value={formatDuration(totalSeconds)}
          hint={`${byProject.length} проектов с записями`}
          icon={<Clock3 />}
          points={daily.slice(-7).map((point) => point.seconds)}
        />
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-8" />}
          title="Проектов пока нет"
          description="Создайте проект, чтобы группировать задачи и видеть распределение времени."
          action={
            <Button onClick={() => setOpen(true)}>
              <Plus />
              Новый проект
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-[15px] font-semibold">Все проекты</h2>
            <span className="text-[11px] text-muted-foreground">{projects.length}</span>
          </div>
          <div className="border-t border-border/60" />
          <table className="crm-table">
            <thead>
              <tr>
                <th>Проект</th>
                <th className="w-[100px] text-right">Задачи</th>
                <th className="w-[130px] text-right">За 30 дней</th>
                <th className="w-[160px]">Доля</th>
                <th className="w-[64px]" />
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const seconds = totals.get(project.name) ?? 0
                const share = totalSeconds > 0 ? Math.round((seconds / totalSeconds) * 100) : 0
                return (
                  <tr key={project.id} className="group">
                    <td>
                      <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="flex items-center gap-2.5 text-left transition-colors hover:underline"
                      >
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold"
                          style={{
                            backgroundColor: `${project.color}1a`,
                            color: project.color,
                          }}
                        >
                          {project.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="truncate text-[13px] font-medium">{project.name}</span>
                      </button>
                    </td>
                    <td className="tabular text-right text-[12px] text-muted-foreground">
                      {project.task_count}
                    </td>
                    <td className="tabular text-right text-[12px] font-medium">
                      {seconds > 0 ? formatDuration(seconds) : '—'}
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-foreground"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                        <span className="tabular w-8 text-right text-[11px] text-muted-foreground">
                          {share}%
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="flex justify-end opacity-0 transition-opacity group-hover:opacity-100">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Управление проектом ${project.name}`}
                          onClick={() => setOpen(true)}
                        >
                          <Settings2 />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-card px-4 py-3 text-[11px] text-muted-foreground">
        <ListTodo className="size-3.5" />
        Задачи распределяются по проектам на странице «Задачи» и в диалоге создания задачи.
      </div>

      <ProjectsDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}
