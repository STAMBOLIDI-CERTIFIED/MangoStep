import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import fs from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import {
  createCalendarSchema,
  createEntrySchema,
  createEventSchema,
  createHabitSchema,
  createNoteFolderSchema,
  createSkillSchema,
  renameNoteFolderSchema,
  removeNoteFolderSchema,
  createNoteSchema,
  createProjectSchema,
  createSectionItemSchema,
  createSectionSchema,
  createTaskSchema,
  entryRangeSchema,
  linkEventTaskSchema,
  saveGitHubBackupConfigSchema,
  startPomodoroSchema,
  startTimerSchema,
  tagNameSchema,
  taskFilterSchema,
  timezoneSchema,
  toggleHabitDaySchema,
  updateCalendarSchema,
  updateEventSchema,
  updateHabitSchema,
  updateNoteSchema,
  updateSectionItemSchema,
  updateSectionSchema,
  updateSkillSchema,
  updateTaskSchema,
  uploadCoverDataSchema,
} from '@shared/schemas'
import type { PomodoroStateView, TimerStateView } from '@shared/types'
import * as repo from './db/repositories'
import * as calendarRepo from './db/calendar'
import { syncAllCalendars, syncCalendarById } from './services/ical'
import { timerService } from './services/timer'
import { pomodoroService } from './services/pomodoro'
import { buildReportHtml, reportFileName } from './services/report'
import {
  backupToGitHub,
  getGitHubConfigView,
  getGitHubRepoUrl,
  restoreFromGitHub,
  saveGitHubConfig,
  testGitHubAccess,
} from './services/github'
import { getAppInfo } from './runtime'
import { chooseVaultPath } from './vault/config'
import * as sections from './vault/sections'
import { chooseCover, saveCoverData } from './vault/covers'
import { log } from './logger'

const parse = <T>(schema: z.ZodType<T>, raw: unknown): T => {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join('; ')
    throw new Error(message || 'Некорректные данные')
  }
  return result.data
}

export const broadcastTimer = (state: TimerStateView): void => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('timer:update', state)
  }
}

export const broadcastPomodoro = (state: PomodoroStateView): void => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('pomodoro:update', state)
  }
}

const csvCell = (value: unknown): string => {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

const csvDate = (value: string): string =>
  new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short' }).format(new Date(value))

const csvTime = (value: string): string =>
  new Intl.DateTimeFormat('ru-RU', { timeStyle: 'medium' }).format(new Date(value))

const formatHms = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export const registerIpc = (): void => {
  ipcMain.handle('app:getInfo', () => getAppInfo())
  ipcMain.handle('app:openDataDir', async () => {
    await shell.openPath(getAppInfo().vaultPath || app.getPath('userData'))
  })
  ipcMain.handle('app:chooseVault', async () => {
    const next = await chooseVaultPath()
    if (!next) return null
    const current = getAppInfo().vaultPath
    if (current && next !== current) {
      const existing = await fs.readdir(next).catch(() => [])
      const isVault =
        (await fs.access(path.join(next, 'Tags.md')).then(() => true).catch(() => false)) ||
        (await fs
          .access(path.join(next, '.mangostep', 'initialized'))
          .then(() => true)
          .catch(() => false))
      if (existing.length === 0) {
        await fs.cp(current, next, { recursive: true })
      } else if (!isVault) {
        throw new Error('Выбранная папка не пуста и не является хранилищем MangoStep')
      }
    }
    return next
  })
  ipcMain.handle('app:openExternal', async (_event, raw) => {
    const url = parse(z.string().url().max(2048), raw)
    const protocol = new URL(url).protocol
    if (!['http:', 'https:', 'mailto:'].includes(protocol)) {
      throw new Error('Неподдерживаемая ссылка')
    }
    await shell.openExternal(url)
  })
  ipcMain.handle('github:getConfig', () => getGitHubConfigView())
  ipcMain.handle('github:saveConfig', (_event, raw) =>
    saveGitHubConfig(parse(saveGitHubBackupConfigSchema, raw)),
  )
  ipcMain.handle('github:test', () => testGitHubAccess())
  ipcMain.handle('github:backup', () => backupToGitHub(getAppInfo().vaultPath))
  ipcMain.handle('github:restore', () => restoreFromGitHub(getAppInfo().vaultPath))
  ipcMain.handle('github:openRepo', async () => {
    await shell.openExternal(getGitHubRepoUrl())
  })
  ipcMain.handle('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.handle('window:maximize', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })
  ipcMain.handle('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle('projects:list', () => repo.listProjects())
  ipcMain.handle('projects:create', (_event, raw) =>
    repo.createProject(parse(createProjectSchema, raw)),
  )
  ipcMain.handle('projects:remove', (_event, raw) => repo.deleteProject(parse(z.string().min(1), raw)))

  ipcMain.handle('tags:list', () => repo.listTags())
  ipcMain.handle('tags:create', (_event, raw) => repo.createTag(parse(tagNameSchema, raw)))

  ipcMain.handle('skills:list', () => repo.listSkills())
  ipcMain.handle('skills:create', (_event, raw) =>
    repo.createSkill(parse(createSkillSchema, raw)),
  )
  ipcMain.handle('skills:update', (_event, raw) =>
    repo.updateSkill(parse(updateSkillSchema, raw)),
  )
  ipcMain.handle('skills:remove', (_event, raw) => repo.deleteSkill(parse(z.string().min(1), raw)))

  ipcMain.handle('habits:list', () => repo.listHabits())
  ipcMain.handle('habits:create', (_event, raw) =>
    repo.createHabit(parse(createHabitSchema, raw)),
  )
  ipcMain.handle('habits:update', (_event, raw) =>
    repo.updateHabit(parse(updateHabitSchema, raw)),
  )
  ipcMain.handle('habits:remove', (_event, raw) => repo.deleteHabit(parse(z.string().min(1), raw)))
  ipcMain.handle('habits:toggleDay', (_event, raw) => {
    const input = parse(toggleHabitDaySchema, raw)
    return repo.toggleHabitDay(input.id, input.day)
  })

  ipcMain.handle('tasks:list', (_event, raw) => repo.listTasks(parse(taskFilterSchema, raw)))
  ipcMain.handle('tasks:create', (_event, raw) => repo.createTask(parse(createTaskSchema, raw)))
  ipcMain.handle('tasks:update', (_event, raw) => repo.updateTask(parse(updateTaskSchema, raw)))
  ipcMain.handle('tasks:remove', (_event, raw) => repo.deleteTask(parse(z.string().min(1), raw)))
  ipcMain.handle('tasks:toggleDone', (_event, raw) =>
    repo.toggleTaskDone(parse(z.string().min(1), raw)),
  )

  ipcMain.handle('timer:get', () => timerService.get())
  ipcMain.handle('timer:start', (_event, raw) => {
    const input = parse(startTimerSchema, raw)
    return timerService.start(input.taskId, input.description)
  })
  ipcMain.handle('timer:pause', () => timerService.pause())
  ipcMain.handle('timer:resume', () => timerService.resume())
  ipcMain.handle('timer:stop', () => timerService.stop())
  ipcMain.handle('timer:toggle', () => timerService.toggle())

  ipcMain.handle('entries:list', (_event, raw) => {
    const range = parse(entryRangeSchema, raw)
    return repo.listEntries(range.from, range.to)
  })
  ipcMain.handle('entries:create', (_event, raw) =>
    repo.createEntry(parse(createEntrySchema, raw)),
  )
  ipcMain.handle('entries:remove', (_event, raw) => repo.deleteEntry(parse(z.string().min(1), raw)))
  ipcMain.handle('entries:export', async (_event, raw) => {
    const range = parse(entryRangeSchema, raw)
    const entries = await repo.listEntries(range.from, range.to)
    const result = await dialog.showSaveDialog({
      title: 'Экспорт записей MangoStep',
      defaultPath: path.join(
        app.getPath('documents'),
        `timetrack-${new Date().toISOString().slice(0, 10)}.csv`,
      ),
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    })
    if (result.canceled || !result.filePath) return null

    const header = [
      'Дата',
      'Начало',
      'Конец',
      'Длительность',
      'Секунды',
      'Задача',
      'Проект',
      'Описание',
      'Биллируемая',
      'Источник',
    ]
    const rows = entries.map((entry) => [
      csvDate(entry.started_at),
      csvTime(entry.started_at),
      csvTime(entry.ended_at),
      formatHms(entry.duration_seconds),
      entry.duration_seconds,
      entry.task_title ?? '',
      entry.project_name ?? '',
      entry.description,
      entry.billable ? 'да' : 'нет',
      entry.source === 'manual' ? 'вручную' : 'таймер',
    ])
    const csv = `\uFEFF${[header, ...rows]
      .map((row) => row.map(csvCell).join(';'))
      .join('\r\n')}\r\n`
    await fs.writeFile(result.filePath, csv, 'utf8')
    log.info(`Exported ${entries.length} entries to ${result.filePath}`)
    return result.filePath
  })

  ipcMain.handle('notes:list', () => repo.listNotes())
  ipcMain.handle('notes:folders', () => repo.listNoteFolders())
  ipcMain.handle('notes:createFolder', (_event, raw) =>
    repo.createNoteFolder(parse(createNoteFolderSchema, raw).name),
  )
  ipcMain.handle('notes:renameFolder', (_event, raw) => {
    const input = parse(renameNoteFolderSchema, raw)
    return repo.renameNoteFolder(input.folder, input.name)
  })
  ipcMain.handle('notes:removeFolder', (_event, raw) => {
    const input = parse(removeNoteFolderSchema, raw)
    return repo.removeNoteFolder(input.folder, input.recursive ?? false)
  })
  ipcMain.handle('notes:create', (_event, raw) =>
    repo.createNote(parse(createNoteSchema, raw)),
  )
  ipcMain.handle('notes:update', (_event, raw) =>
    repo.updateNote(parse(updateNoteSchema, raw)),
  )
  ipcMain.handle('notes:remove', (_event, raw) =>
    repo.deleteNote(parse(z.string().min(1), raw)),
  )

  ipcMain.handle('sections:list', () => sections.listSections())
  ipcMain.handle('sections:create', (_event, raw) =>
    sections.createSection(parse(createSectionSchema, raw)),
  )
  ipcMain.handle('sections:update', (_event, raw) =>
    sections.updateSection(parse(updateSectionSchema, raw)),
  )
  ipcMain.handle('sections:remove', (_event, raw) =>
    sections.removeSection(parse(z.string().min(1), raw)),
  )
  ipcMain.handle('sections:items', (_event, raw) =>
    sections.listSectionItems(parse(z.string().min(1), raw)),
  )
  ipcMain.handle('sections:createItem', (_event, raw) =>
    sections.createSectionItem(parse(createSectionItemSchema, raw)),
  )
  ipcMain.handle('sections:updateItem', (_event, raw) =>
    sections.updateSectionItem(parse(updateSectionItemSchema, raw)),
  )
  ipcMain.handle('sections:removeItem', (_event, raw) =>
    sections.removeSectionItem(parse(z.string().min(1), raw)),
  )
  ipcMain.handle('sections:uploadCover', () => chooseCover())
  ipcMain.handle('sections:uploadCoverData', (_event, raw) =>
    saveCoverData(parse(uploadCoverDataSchema, raw)),
  )

  ipcMain.handle('reports:exportPdf', async (_event, raw) => {
    const range = parse(entryRangeSchema, raw)
    const html = await buildReportHtml(range)
    const result = await dialog.showSaveDialog({
      title: 'Экспорт отчёта MangoStep',
      defaultPath: path.join(app.getPath('documents'), reportFileName(range)),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (result.canceled || !result.filePath) return null

    const reportWindow = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      webPreferences: { sandbox: true, contextIsolation: true },
    })
    try {
      await reportWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      await new Promise((resolve) => setTimeout(resolve, 250))
      const pdf = await reportWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      })
      await fs.writeFile(result.filePath, pdf)
      log.info(`Exported PDF report to ${result.filePath}`)
      return result.filePath
    } finally {
      reportWindow.destroy()
    }
  })

  ipcMain.handle('pomodoro:get', () => pomodoroService.getView())
  ipcMain.handle('pomodoro:start', (_event, raw) =>
    pomodoroService.start(parse(startPomodoroSchema, raw)),
  )
  ipcMain.handle('pomodoro:stop', () => pomodoroService.stop())
  ipcMain.handle('pomodoro:skip', () => pomodoroService.skip())

  ipcMain.handle('stats:summary', () => repo.getSummary())
  ipcMain.handle('stats:daily', (_event, raw) => repo.getDaily(parse(z.number().int().min(1).max(366), raw)))
  ipcMain.handle('stats:byProject', (_event, raw) =>
    repo.getByProject(parse(z.number().int().min(1).max(366), raw)),
  )
  ipcMain.handle('stats:streak', () => repo.getStreak())

  ipcMain.handle('calendars:list', () => calendarRepo.listCalendars())
  ipcMain.handle('calendars:create', (_event, raw) =>
    calendarRepo.createCalendar(parse(createCalendarSchema, raw)),
  )
  ipcMain.handle('calendars:update', (_event, raw) =>
    calendarRepo.updateCalendar(parse(updateCalendarSchema, raw)),
  )
  ipcMain.handle('calendars:remove', (_event, raw) =>
    calendarRepo.removeCalendar(parse(z.string().min(1), raw)),
  )
  ipcMain.handle('calendars:sync', (_event, raw) =>
    syncCalendarById(parse(z.string().min(1), raw)),
  )
  ipcMain.handle('calendars:syncAll', () => syncAllCalendars())

  ipcMain.handle('events:list', (_event, raw) => {
    const range = parse(entryRangeSchema, raw)
    return calendarRepo.listEvents(range.from, range.to)
  })
  ipcMain.handle('events:upcoming', (_event, raw) => {
    const limit = parse(z.number().int().min(1).max(20).optional(), raw) ?? 5
    return calendarRepo.listUpcomingEvents(new Date().toISOString(), limit)
  })
  ipcMain.handle('events:create', (_event, raw) =>
    calendarRepo.createEvent(parse(createEventSchema, raw)),
  )
  ipcMain.handle('events:update', (_event, raw) =>
    calendarRepo.updateEvent(parse(updateEventSchema, raw)),
  )
  ipcMain.handle('events:remove', (_event, raw) =>
    calendarRepo.deleteEvent(parse(z.string().min(1), raw)),
  )
  ipcMain.handle('events:linkTask', (_event, raw) => {
    const input = parse(linkEventTaskSchema, raw)
    return calendarRepo.linkEventTask(input.id, input.taskId)
  })

  ipcMain.handle('settings:get', () => repo.getSettingsView())
  ipcMain.handle('settings:setTimezone', async (_event, raw) => {
    const timezone = parse(timezoneSchema, raw)
    await repo.setSetting('timezone', timezone)
  })
  ipcMain.handle('settings:setDailyGoal', async (_event, raw) => {
    const minutes = parse(z.number().int().min(30).max(1440), raw)
    await repo.setSetting('daily_goal_minutes', minutes)
  })
  ipcMain.handle('settings:setTheme', async (_event, raw) => {
    const theme = parse(z.enum(['light', 'dark']), raw)
    await repo.setSetting('theme', theme)
  })
  ipcMain.handle('settings:restart', () => {
    app.relaunch()
    app.quit()
  })
}
