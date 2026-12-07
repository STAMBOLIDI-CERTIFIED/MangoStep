import { Fragment, useMemo, useState } from 'react'
import { Clock3, FileDown, Plus, Trash2 } from 'lucide-react'
import type { TimeEntry } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { ManualEntryDialog } from '@/components/ManualEntryDialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  cn,
  formatDay,
  formatDuration,
  formatTime,
  localDayKey,
  plural,
  rangeForDays,
} from '@/lib/utils'

const ranges = [7, 14, 30, 90]

interface DayGroup {
  day: string
  total: number
  entries: TimeEntry[]
}

export const TimePage = ({ embedded = false }: { embedded?: boolean } = {}): React.JSX.Element => {
  const entries = useAppStore((state) => state.entries)
  const historyDays = useAppStore((state) => state.historyDays)
  const setHistoryDays = useAppStore((state) => state.setHistoryDays)
  const removeEntry = useAppStore((state) => state.removeEntry)
  const setNotice = useAppStore((state) => state.setNotice)
  const setError = useAppStore((state) => state.setError)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  const groups = useMemo(() => {
    const map = new Map<string, DayGroup>()
    for (const entry of entries) {
      const key = localDayKey(new Date(entry.started_at))
      const group = map.get(key) ?? { day: key, total: 0, entries: [] }
      group.total += entry.duration_seconds
      group.entries.push(entry)
      map.set(key, group)
    }
    return Array.from(map.values()).sort((a, b) => b.day.localeCompare(a.day))
  }, [entries])

  const total = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.duration_seconds, 0),
    [entries],
  )

  const exportCsv = async (): Promise<void> => {
    setExporting(true)
    try {
      const file = await window.timetrack.entries.export(rangeForDays(historyDays))
      if (file) setNotice(`CSV сохранён: ${file}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className={embedded ? 'space-y-3' : 'space-y-4'}>
      {!embedded && (
      <PageHeader
        title="Время"
        description="Учтённое время по дням: сессии таймера и ручные записи."
        action={
          <div className="flex gap-2">
            <Button variant="outline" disabled={exporting || entries.length === 0} onClick={() => void exportCsv()}>
              <FileDown />
              Экспорт CSV
            </Button>
            <Button onClick={() => setDialogOpen(true)}>
              <Plus />
              Добавить запись
            </Button>
          </div>
        }
      />
      )}

      {!embedded && (
      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border bg-card">
        {[
          {
            label: `За ${historyDays} дней`,
            value: formatDuration(total),
            hint: `${entries.length} ${plural(entries.length, 'запись', 'записи', 'записей')}`,
          },
          {
            label: 'В среднем за день',
            value: formatDuration(entries.length > 0 ? Math.round(total / historyDays) : 0),
            hint: 'С учётом пустых дней',
          },
          {
            label: 'Активных дней',
            value: String(groups.length),
            hint: `из ${historyDays}`,
          },
        ].map((stat) => (
          <div key={stat.label} className="px-3.5 py-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {stat.label}
            </div>
            <div className="mt-1.5 text-[17px] font-semibold tabular leading-none">{stat.value}</div>
            <div className="mt-1 text-[10px] text-muted-foreground">{stat.hint}</div>
          </div>
        ))}
      </div>
      )}

      <div className="flex items-center justify-between">
        {!embedded ? (
        <div className="flex gap-0.5 rounded-md border border-border bg-card p-0.5">
          {ranges.map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => void setHistoryDays(days)}
              className={cn(
                'h-7 rounded px-2.5 text-[11px] transition-colors',
                historyDays === days
                  ? 'bg-secondary font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              )}
            >
              {days} дн.
            </button>
          ))}
        </div>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {entries.length} {plural(entries.length, 'запись', 'записи', 'записей')} ·{' '}
            <span className="tabular font-medium text-foreground">{formatDuration(total)}</span>
          </span>
        )}
        <div className="flex items-center gap-2">
          {embedded && (
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <Plus />
              Добавить запись
            </Button>
          )}
          {!embedded && (
            <span className="text-xs text-muted-foreground">
              Всего:{' '}
              <span className="tabular font-medium text-foreground">{formatDuration(total)}</span>
            </span>
          )}
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Clock3 className="size-8" />}
          title="Записей пока нет"
          description="Запустите таймер на экране «Обзор» или добавьте запись вручную."
          action={
            <Button onClick={() => setDialogOpen(true)}>
              <Plus />
              Добавить запись
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <table className="crm-table">
            <thead>
              <tr>
                <th className="w-[150px]">Время</th>
                <th>Задача</th>
                <th className="w-[180px]">Проект</th>
                <th className="w-[90px]">Источник</th>
                <th className="w-[100px] text-right">Длительность</th>
                <th className="w-[44px]" />
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group.day}>
                  <tr className="bg-secondary/30 hover:bg-secondary/30">
                    <td colSpan={6} className="bg-secondary/40 px-4 py-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {formatDay(`${group.day}T12:00:00`)}
                        </span>
                        <span className="tabular text-[11px] font-medium text-muted-foreground">
                          {formatDuration(group.total)}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {group.entries.map((entry) => (
                    <tr key={entry.id} className="group">
                      <td className="tabular text-[11px] text-muted-foreground">
                        {formatTime(entry.started_at)} — {formatTime(entry.ended_at)}
                      </td>
                      <td className="max-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[12px]">
                            {entry.description || entry.task_title || 'Без описания'}
                          </span>
                          {entry.billable && (
                            <Badge variant="success" className="shrink-0 px-1.5 py-0 text-[9px]">
                              billable
                            </Badge>
                          )}
                        </div>
                        {entry.task_title && entry.task_title !== entry.description && (
                          <div className="truncate text-[10px] text-muted-foreground">
                            {entry.task_title}
                          </div>
                        )}
                      </td>
                      <td className="max-w-0 truncate text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: entry.project_color ?? '#94a3b8' }}
                          />
                          <span className="truncate">{entry.project_name ?? 'Без проекта'}</span>
                        </span>
                      </td>
                      <td className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {entry.source === 'manual' ? 'вручную' : 'таймер'}
                      </td>
                      <td className="tabular text-right text-[11px] font-medium">
                        {formatDuration(entry.duration_seconds)}
                      </td>
                      <td>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Удалить запись"
                          className="opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                          onClick={() => {
                            if (confirm('Удалить эту запись?')) void removeEntry(entry.id)
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ManualEntryDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  )
}
