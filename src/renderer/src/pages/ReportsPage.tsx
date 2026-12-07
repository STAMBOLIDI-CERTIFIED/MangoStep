import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'
import { CalendarRange, Clock3, FileDown, FileText, Layers, ListChecks } from 'lucide-react'
import type { TimeEntry } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { KpiCard } from '@/components/KpiCard'
import { TimePage } from '@/pages/TimePage'
import { Button } from '@/components/ui/button'
import {
  cn,
  formatDuration,
  formatShortDay,
  plural,
  localDayKey,
  rangeForDays,
} from '@/lib/utils'

const ranges = [7, 14, 30, 90]

export const ReportsPage = (): React.JSX.Element => {
  const entries = useAppStore((state) => state.entries)
  const historyDays = useAppStore((state) => state.historyDays)
  const setHistoryDays = useAppStore((state) => state.setHistoryDays)
  const reportsTab = useAppStore((state) => state.reportsTab)
  const setReportsTab = useAppStore((state) => state.setReportsTab)
  const setNotice = useAppStore((state) => state.setNotice)
  const setError = useAppStore((state) => state.setError)
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null)
  const [heatEntries, setHeatEntries] = useState<TimeEntry[]>([])

  useEffect(() => {
    let active = true
    window.timetrack.entries
      .list(rangeForDays(84))
      .then((rows) => {
        if (active) setHeatEntries(rows)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [entries])

  const total = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.duration_seconds, 0),
    [entries],
  )

  const byDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of entries) {
      const key = localDayKey(new Date(entry.started_at))
      map.set(key, (map.get(key) ?? 0) + entry.duration_seconds)
    }
    return Array.from(map.entries())
      .map(([day, seconds]) => ({ day, seconds, plot: Math.max(seconds, 60) }))
      .sort((a, b) => a.day.localeCompare(b.day))
  }, [entries])

  const byProject = useMemo(() => {
    const map = new Map<string, { name: string; color: string; seconds: number }>()
    for (const entry of entries) {
      const name = entry.project_name ?? 'Без проекта'
      const row = map.get(name) ?? {
        name,
        color: entry.project_color ?? '#94A3B8',
        seconds: 0,
      }
      row.seconds += entry.duration_seconds
      map.set(name, row)
    }
    return Array.from(map.values()).sort((a, b) => b.seconds - a.seconds)
  }, [entries])

  const byTask = useMemo(() => {
    const map = new Map<string, { title: string; project: string; seconds: number }>()
    for (const entry of entries) {
      const title = entry.task_title ?? entry.description ?? 'Без задачи'
      const key = `${entry.task_id ?? 'none'}:${title}`
      const row = map.get(key) ?? {
        title,
        project: entry.project_name ?? 'Без проекта',
        seconds: 0,
      }
      row.seconds += entry.duration_seconds
      map.set(key, row)
    }
    return Array.from(map.values())
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 10)
  }, [entries])

  const activeDays = byDay.filter((point) => point.seconds > 0).length
  const averagePerDay = activeDays > 0 ? Math.round(total / activeDays) : 0
  const heat = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of heatEntries) {
      const key = localDayKey(new Date(entry.started_at))
      map.set(key, (map.get(key) ?? 0) + entry.duration_seconds)
    }
    const end = new Date()
    end.setHours(0, 0, 0, 0)
    const start = new Date(end)
    start.setDate(start.getDate() - 83)
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    const cells: { day: string; seconds: number }[] = []
    for (const cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      const key = localDayKey(cursor)
      cells.push({ day: key, seconds: map.get(key) ?? 0 })
    }
    return { cells, max: Math.max(1, ...cells.map((cell) => cell.seconds)) }
  }, [heatEntries])
  const bestDay = useMemo(
    () => byDay.reduce((best, point) => (point.seconds > best.seconds ? point : best), byDay[0]),
    [byDay],
  )
  const bestHour = useMemo(() => {
    const buckets = new Array<number>(24).fill(0)
    for (const entry of entries) {
      buckets[new Date(entry.started_at).getHours()] += entry.duration_seconds
    }
    const hour = buckets.reduce((best, value, index) => (value > buckets[best] ? index : best), 0)
    return { hour, seconds: buckets[hour] }
  }, [entries])
  const topProject = byProject[0]
  const sparkline = byDay.slice(-7).map((point) => point.seconds)
  const chartMax = byDay.reduce(
    (best, point, index) => (point.seconds > byDay[best].seconds ? index : best),
    0,
  )

  const exportCsv = async (): Promise<void> => {
    setExporting('csv')
    try {
      const file = await window.timetrack.entries.export(rangeForDays(historyDays))
      if (file) setNotice(`CSV сохранён: ${file}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setExporting(null)
    }
  }

  const exportPdf = async (): Promise<void> => {
    setExporting('pdf')
    try {
      const file = await window.timetrack.reports.exportPdf(rangeForDays(historyDays))
      if (file) setNotice(`PDF сохранён: ${file}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setExporting(null)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Отчёты"
        description="Сводка и журнал учтённого времени за период."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={exporting !== null || entries.length === 0}
              onClick={() => void exportCsv()}
            >
              <FileDown />
              CSV
            </Button>
            <Button
              disabled={exporting !== null || entries.length === 0}
              onClick={() => void exportPdf()}
            >
              <FileText />
              Экспорт PDF
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border">
        <div className="flex items-center gap-5" role="tablist" aria-label="Разделы отчётов">
          {[
            { id: 'analytics' as const, label: 'Сводка' },
            { id: 'entries' as const, label: 'Записи' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={reportsTab === tab.id}
              onClick={() => setReportsTab(tab.id)}
              className={cn(
                '-mb-1.5 h-9 border-b-2 px-1 text-[13px] transition-colors',
                reportsTab === tab.id
                  ? 'border-foreground font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="mb-1 flex gap-1 rounded-lg border border-border bg-card p-1">
            {ranges.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => void setHistoryDays(days)}
                className={cn(
                  'h-7 rounded-md px-2.5 text-[11px] transition-colors',
                  historyDays === days
                    ? 'bg-secondary font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {days} дн.
              </button>
            ))}
          </div>
        </div>
      </div>

      {reportsTab === 'entries' ? (
        <TimePage embedded />
      ) : (
        <>

      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <KpiCard
          label="Всего времени"
          value={formatDuration(total)}
          hint={`${entries.length} ${plural(entries.length, 'запись', 'записи', 'записей')}`}
          icon={<Clock3 />}
          points={sparkline}
        />
        <KpiCard
          label="Активных дней"
          value={String(activeDays)}
          hint={`из ${historyDays}`}
          icon={<CalendarRange />}
          points={sparkline}
        />
        <KpiCard
          label="В среднем в день"
          value={formatDuration(averagePerDay)}
          hint="По активным дням"
          icon={<Layers />}
        />
        <KpiCard
          label="Проектов"
          value={String(byProject.length)}
          hint="С учтённым временем"
          icon={<ListChecks />}
        />
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={<Clock3 className="size-8" />}
          title="Нет данных за период"
          description="Запустите таймер на «Обзоре» или добавьте запись вручную на вкладке «Записи»."
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold">Динамика по дням</h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Всего за период {formatDuration(total)}
                </p>
              </div>
              <span className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-muted-foreground">
                {historyDays} дней
              </span>
            </div>
            <div className="border-t border-dashed border-border" />
            <div className="h-[260px] w-full px-3 py-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byDay} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="4 4" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickFormatter={(value: string) => formatShortDay(`${value}T12:00:00`)}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--secondary) / 0.6)' }}
                    contentStyle={{
                      background: 'hsl(var(--foreground))',
                      border: 'none',
                      borderRadius: 10,
                      fontSize: 12,
                      color: 'hsl(var(--background))',
                    }}
                    labelStyle={{ color: 'hsl(var(--background) / 0.7)' }}
                    labelFormatter={(label) => formatShortDay(`${String(label)}T12:00:00`)}
                    formatter={(value, _name, item) => [
                      formatDuration(
                        Number(
                          (item?.payload as { seconds?: number } | undefined)?.seconds ?? value,
                        ),
                      ),
                      'Время',
                    ]}
                  />
                  <Bar dataKey="plot" radius={[6, 6, 0, 0]} maxBarSize={38}>
                    {byDay.map((point, index) => (
                      <Cell
                        key={point.day}
                        fill={
                          index === chartMax && point.seconds > 0
                            ? 'hsl(var(--foreground))'
                            : 'hsl(var(--muted-foreground) / 0.22)'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold">Карта активности</h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">Последние 12 недель</p>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {heat.cells.filter((cell) => cell.seconds > 0).length} активных дней
              </span>
            </div>
            <div className="border-t border-border/60" />
            <div className="overflow-x-auto px-5 py-4">
              <div
                className="grid gap-[3px]"
                style={{ gridAutoFlow: 'column', gridTemplateRows: 'repeat(7, 11px)' }}
              >
                {heat.cells.map((cell) => (
                  <span
                    key={cell.day}
                    title={`${cell.day} · ${formatDuration(cell.seconds)}`}
                    className="size-[11px] rounded-[3px]"
                    style={{
                      backgroundColor:
                        cell.seconds === 0
                          ? 'hsl(var(--secondary))'
                          : `hsl(var(--success) / ${0.12 + Math.min(1, cell.seconds / heat.max) * 0.8})`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border/70 bg-card px-4 py-3">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Лучший день</div>
              <div className="mt-1 text-[13px] font-medium">
                {bestDay ? formatShortDay(`${bestDay.day}T12:00:00`) : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {bestDay ? formatDuration(bestDay.seconds) : 'Нет данных'}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-card px-4 py-3">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Пик продуктивности</div>
              <div className="mt-1 text-[13px] font-medium">
                {bestHour.seconds > 0 ? `${String(bestHour.hour).padStart(2, '0')}:00–${String((bestHour.hour + 1) % 24).padStart(2, '0')}:00` : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {bestHour.seconds > 0 ? formatDuration(bestHour.seconds) : 'Нет данных'}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-card px-4 py-3">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Главный проект</div>
              <div className="mt-1 truncate text-[13px] font-medium">{topProject?.name ?? '—'}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {topProject && total > 0
                  ? `${Math.round((topProject.seconds / total) * 100)}% времени`
                  : 'Нет данных'}
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between px-5 py-4">
                <h2 className="text-[15px] font-semibold">Проекты</h2>
                <span className="text-[11px] text-muted-foreground">{byProject.length}</span>
              </div>
              <div className="border-t border-border/60" />
              <div className="divide-y divide-border/50">
                {byProject.map((row) => (
                  <div key={row.name} className="flex items-center gap-3 px-5 py-3">
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold"
                      style={{ backgroundColor: `${row.color}1a`, color: row.color }}
                    >
                      {row.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{row.name}</span>
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">
                        {total > 0 ? `${Math.round((row.seconds / total) * 100)}% времени` : '0%'}
                      </span>
                    </span>
                    <span className="tabular text-[12px] font-medium">
                      {formatDuration(row.seconds)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between px-5 py-4">
                <h2 className="text-[15px] font-semibold">Топ задач</h2>
                <span className="text-[11px] text-muted-foreground">{byTask.length}</span>
              </div>
              <div className="border-t border-border/60" />
              <div className="divide-y divide-border/50">
                {byTask.map((row, index) => (
                  <div key={`${row.project}:${row.title}`} className="flex items-center gap-3 px-5 py-3">
                    <span className="tabular w-4 shrink-0 text-[11px] text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{row.title}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                        {row.project}
                      </span>
                    </span>
                    <span className="tabular text-[12px] font-medium">
                      {formatDuration(row.seconds)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
        </>
      )}
    </div>
  )
}
