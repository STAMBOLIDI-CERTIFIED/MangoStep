import fs from 'node:fs'
import path from 'node:path'
import { log } from '../logger'
import { importRecords, initVault, markInitialized, vaultExists } from './store'

interface LegacyDump {
  projects?: Record<string, unknown>[]
  tags?: Record<string, unknown>[]
  tasks?: Record<string, unknown>[]
  task_tags?: Record<string, unknown>[]
  timer_state?: Record<string, unknown>[]
  time_entries?: Record<string, unknown>[]
  calendars?: Record<string, unknown>[]
  events?: Record<string, unknown>[]
  notes?: Record<string, unknown>[]
  settings?: Record<string, unknown>[]
}

const recordArray = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
      )
    : []

export const importLegacyDump = (vaultPath: string, dumpFile: string): boolean => {
  if (!fs.existsSync(dumpFile)) return false
  if (vaultExists(vaultPath)) return false
  let dump: LegacyDump
  try {
    dump = JSON.parse(fs.readFileSync(dumpFile, 'utf8')) as LegacyDump
  } catch (error) {
    log.warn(`Could not read legacy dump ${dumpFile}`, error)
    return false
  }

  const projects = recordArray(dump.projects)
  const tags = recordArray(dump.tags)
  const taskTags = recordArray(dump.task_tags)
  const tasks = recordArray(dump.tasks)
  const entries = recordArray(dump.time_entries)
  const calendars = recordArray(dump.calendars)
  const events = recordArray(dump.events)
  const notes = recordArray(dump.notes)
  const settingsRows = recordArray(dump.settings)
  const timerRows = recordArray(dump.timer_state)

  const tagNames = new Map<string, string>()
  for (const tag of tags) {
    const id = typeof tag.id === 'string' ? tag.id : ''
    const name = typeof tag.name === 'string' ? tag.name : ''
    if (id && name) tagNames.set(id, name)
  }

  const projectById = new Map(projects.map((project) => [String(project.id), project]))
  const taskById = new Map(tasks.map((task) => [String(task.id), task]))

  const tagsByTask = new Map<string, string[]>()
  for (const link of taskTags) {
    const taskId = typeof link.task_id === 'string' ? link.task_id : ''
    const tagId = typeof link.tag_id === 'string' ? link.tag_id : ''
    const name = tagNames.get(tagId)
    if (!taskId || !name) continue
    const list = tagsByTask.get(taskId) ?? []
    list.push(name)
    tagsByTask.set(taskId, list)
  }

  const normalizedTasks = tasks.map((task) => ({
    ...task,
    tags: tagsByTask.get(String(task.id)) ?? [],
    note_md: task.note_md ?? task.notes ?? '',
  }))

  const normalizedEntries = entries.map((entry) => {
    const task = entry.task_id ? taskById.get(String(entry.task_id)) : undefined
    const project = entry.project_id ? projectById.get(String(entry.project_id)) : undefined
    return {
      ...entry,
      task_title: task?.title ?? null,
      project_name: project?.name ?? null,
      project_color: project?.color ?? null,
    }
  })

  const settings: Record<string, unknown> = {}
  for (const row of settingsRows) {
    const key = typeof row.key === 'string' ? row.key : ''
    if (key) settings[key] = row.value
  }

  initVault(vaultPath)
  importRecords({
    projects,
    tasks: normalizedTasks,
    entries: normalizedEntries,
    calendars,
    events,
    notes,
    tags: tags.map((tag) => String(tag.name ?? '')).filter(Boolean),
    settings: {
      timezone: typeof settings.timezone === 'string' ? settings.timezone : undefined,
      week_starts_on: settings.week_start === 0 ? 0 : 1,
      daily_goal_minutes:
        typeof settings.daily_goal_minutes === 'number' ? settings.daily_goal_minutes : undefined,
      theme: settings.theme === 'dark' ? 'dark' : 'light',
      pomodoro_config: settings.pomodoro_config,
    },
    timer: timerRows[0] ?? null,
  })
  markInitialized()

  const importedFile = dumpFile.replace(/\.json$/i, '.imported.json')
  try {
    fs.renameSync(dumpFile, importedFile)
  } catch {
    // Leave the dump in place if it cannot be renamed.
  }
  log.info(`Imported legacy PostgreSQL data into ${vaultPath}`)
  return true
}
