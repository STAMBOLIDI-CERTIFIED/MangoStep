import type { EntryRange, TimeEntry } from '@shared/types'
import { listEntries } from '../db/repositories'

interface ProjectRow {
  name: string
  seconds: number
}

interface TaskRow {
  title: string
  project: string
  seconds: number
}

interface DayRow {
  day: string
  seconds: number
  entries: number
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const duration = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  if (hours > 0) return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`
  if (minutes > 0) return `${minutes} мин`
  return `${safe} сек`
}

const dayKey = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(iso),
  )

const shortDate = (iso: string): string =>
  new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' }).format(new Date(iso))

const time = (iso: string): string =>
  new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

const percent = (value: number, total: number): string =>
  total > 0 ? `${Math.round((value / total) * 100)}%` : '0%'

export const reportFileName = (range: EntryRange): string =>
  `timetrack-report-${dayKey(new Date(range.from))}.pdf`

export const buildReportHtml = async (range: EntryRange): Promise<string> => {
  const entries = await listEntries(range.from, range.to)
  const total = entries.reduce((sum, entry) => sum + entry.duration_seconds, 0)

  const projects = new Map<string, ProjectRow>()
  const tasks = new Map<string, TaskRow>()
  const days = new Map<string, DayRow>()

  for (const entry of entries) {
    const projectName = entry.project_name ?? 'Без проекта'
    const project = projects.get(projectName) ?? { name: projectName, seconds: 0 }
    project.seconds += entry.duration_seconds
    projects.set(projectName, project)

    const title = entry.task_title ?? entry.description ?? 'Без задачи'
    const taskKey = `${entry.task_id ?? 'none'}:${title}`
    const task = tasks.get(taskKey) ?? { title, project: projectName, seconds: 0 }
    task.seconds += entry.duration_seconds
    tasks.set(taskKey, task)

    const key = dayKey(new Date(entry.started_at))
    const day = days.get(key) ?? { day: key, seconds: 0, entries: 0 }
    day.seconds += entry.duration_seconds
    day.entries += 1
    days.set(key, day)
  }

  const projectRows = [...projects.values()].sort((a, b) => b.seconds - a.seconds)
  const taskRows = [...tasks.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 40)
  const dayRows = [...days.values()].sort((a, b) => b.day.localeCompare(a.day))
  const average = entries.length > 0 ? Math.round(total / entries.length) : 0

  const entryRows = entries
    .map(
      (entry: TimeEntry) => `
        <tr>
          <td class="nowrap">${shortDate(entry.started_at)}</td>
          <td class="nowrap muted">${time(entry.started_at)} — ${time(entry.ended_at)}</td>
          <td>${escapeHtml(entry.task_title ?? entry.description ?? '—')}</td>
          <td>${escapeHtml(entry.project_name ?? '—')}</td>
          <td class="right nowrap">${duration(entry.duration_seconds)}</td>
        </tr>`,
    )
    .join('')

  const projectTable = projectRows
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.name)}</td>
          <td class="right nowrap">${duration(row.seconds)}</td>
          <td class="right nowrap muted">${percent(row.seconds, total)}</td>
        </tr>`,
    )
    .join('')

  const taskTable = taskRows
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.title)}</td>
          <td class="muted">${escapeHtml(row.project)}</td>
          <td class="right nowrap">${duration(row.seconds)}</td>
        </tr>`,
    )
    .join('')

  const dayTable = dayRows
    .map(
      (row) => `
        <tr>
          <td>${longDate(`${row.day}T12:00:00`)}</td>
          <td class="right nowrap muted">${row.entries}</td>
          <td class="right nowrap">${duration(row.seconds)}</td>
        </tr>`,
    )
    .join('')

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(`MangoStep · ${shortDate(range.from)} — ${shortDate(range.to)}`)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  html, body { background: #ffffff; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif;
    color: #0f172a;
    font-size: 11px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .brand { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
  .brand-name { font-size: 15px; font-weight: 700; letter-spacing: -0.2px; }
  .brand-meta { color: #64748b; font-size: 10px; }
  h1 { font-size: 22px; margin: 18px 0 2px; letter-spacing: -0.4px; }
  .subtitle { color: #64748b; margin: 0 0 16px; font-size: 11px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .stat { border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
  .stat-label { color: #64748b; font-size: 9px; text-transform: uppercase; letter-spacing: 0.6px; }
  .stat-value { font-size: 16px; font-weight: 650; margin-top: 2px; }
  h2 { font-size: 12px; margin: 18px 0 6px; text-transform: uppercase; letter-spacing: 0.6px; color: #334155; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: 0.6px; color: #64748b; border-bottom: 1px solid #e2e8f0; padding: 5px 6px; }
  td { border-bottom: 1px solid #f1f5f9; padding: 5px 6px; vertical-align: top; }
  tr { break-inside: avoid; }
  .right { text-align: right; }
  .nowrap { white-space: nowrap; }
  .muted { color: #64748b; }
  .foot { margin-top: 18px; color: #94a3b8; font-size: 9px; display: flex; justify-content: space-between; }
  .split { display: grid; grid-template-columns: 3fr 2fr; gap: 18px; }
  .empty { color: #94a3b8; font-size: 10px; padding: 6px; }
</style>
</head>
<body>
  <div class="brand">
    <div class="brand-name">MangoStep</div>
    <div class="brand-meta">Отчёт по времени</div>
  </div>
  <h1>Сводка за период</h1>
  <p class="subtitle">${longDate(range.from)} — ${longDate(range.to)}</p>

  <div class="grid">
    <div class="stat"><div class="stat-label">Всего времени</div><div class="stat-value">${duration(total)}</div></div>
    <div class="stat"><div class="stat-label">Записей</div><div class="stat-value">${entries.length}</div></div>
    <div class="stat"><div class="stat-label">Средняя запись</div><div class="stat-value">${duration(average)}</div></div>
    <div class="stat"><div class="stat-label">Активных дней</div><div class="stat-value">${dayRows.length}</div></div>
  </div>

  <div class="split">
    <div>
      <h2>Проекты</h2>
      <table>
        <thead><tr><th>Проект</th><th class="right">Время</th><th class="right">Доля</th></tr></thead>
        <tbody>${projectTable || '<tr><td colspan="3" class="empty">Нет данных за период</td></tr>'}</tbody>
      </table>

      <h2>Задачи</h2>
      <table>
        <thead><tr><th>Задача</th><th>Проект</th><th class="right">Время</th></tr></thead>
        <tbody>${taskTable || '<tr><td colspan="3" class="empty">Нет данных за период</td></tr>'}</tbody>
      </table>
    </div>

    <div>
      <h2>По дням</h2>
      <table>
        <thead><tr><th>День</th><th class="right">Записей</th><th class="right">Время</th></tr></thead>
        <tbody>${dayTable || '<tr><td colspan="3" class="empty">Нет данных за период</td></tr>'}</tbody>
      </table>
    </div>
  </div>

  <h2>Записи</h2>
  <table>
    <thead><tr><th>Дата</th><th>Интервал</th><th>Задача</th><th>Проект</th><th class="right">Время</th></tr></thead>
    <tbody>${entryRows || '<tr><td colspan="5" class="empty">Нет данных за период</td></tr>'}</tbody>
  </table>

  <div class="foot">
    <span>Сформировано ${longDate(new Date().toISOString())} · MangoStep</span>
    <span>${entries.length} записей</span>
  </div>
</body>
</html>`
}
