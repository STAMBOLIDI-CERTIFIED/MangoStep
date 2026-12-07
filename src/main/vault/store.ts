import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type {
  CalendarEvent,
  CalendarKind,
  CalendarSource,
  CreateCalendarInput,
  CreateEntryInput,
  CreateEventInput,
  CreateHabitInput,
  CreateNoteInput,
  CreateSkillInput,
  CreateProjectInput,
  CreateTaskInput,
  DailyPoint,
  Habit,
  Note,
  Skill,
  Project,
  ProjectBreakdown,
  SettingsView,
  StatsSummary,
  Tag,
  Task,
  TaskFilter,
  TaskStatus,
  TimeEntry,
  TimerStateView,
  UpdateCalendarInput,
  UpdateEventInput,
  UpdateHabitInput,
  UpdateNoteInput,
  UpdateSkillInput,
  UpdateTaskInput,
} from '@shared/types'
import {
  asBoolean,
  asNullableNumber,
  asNullableString,
  asNumber,
  asRecordArray,
  asString,
  asStringArray,
  fileNameFor,
  isoDate,
  isoNow,
  listMarkdown,
  localDayKey,
  readDoc,
  removeFile,
  slugify,
  writeDoc,
} from './doc'

interface ProjectRecord {
  id: string
  name: string
  color: string
  archived_at: string | null
  created_at: string
}

interface TaskRecord {
  id: string
  project_id: string | null
  sprint_id: string | null
  title: string
  notes: string | null
  note_md: string | null
  status: TaskStatus
  priority: number
  estimate_minutes: number | null
  due_at: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
  tags: string[]
}

interface SkillRecord {
  id: string
  name: string
  level: number
  target: number
  color: string
  created_at: string
  updated_at: string
}

interface HabitRecord {
  id: string
  name: string
  color: string
  target_per_week: number
  skill_id: string | null
  completed_days: string[]
  created_at: string
  updated_at: string
}

interface EntryRecord {
  id: string
  task_id: string | null
  project_id: string | null
  description: string
  started_at: string
  ended_at: string
  duration_seconds: number
  billable: boolean
  source: string
  task_title: string | null
  project_name: string | null
  project_color: string | null
}

interface CalendarRecord {
  id: string
  name: string
  color: string
  kind: CalendarKind
  ical_url: string | null
  sync_enabled: boolean
  last_synced_at: string | null
  last_error: string | null
  created_at: string
}

interface EventRecord {
  id: string
  calendar_id: string
  uid: string | null
  title: string
  description: string | null
  location: string | null
  starts_at: string
  ends_at: string
  all_day: boolean
  color: string | null
  status: string
  task_id: string | null
  synced_at: string | null
  created_at: string
  updated_at: string
}

interface NoteRecord {
  id: string
  title: string
  body_md: string
  pinned: boolean
  folder: string
  created_at: string
  updated_at: string
}

interface TimerRecord {
  task_id: string | null
  project_id: string | null
  description: string
  session_started_at: string | null
  segment_started_at: string | null
  accumulated_seconds: number
}

interface SettingsRecord {
  timezone?: string
  week_starts_on?: 0 | 1
  daily_goal_minutes?: number
  theme?: 'light' | 'dark'
  pomodoro_config?: unknown
}

interface VaultData {
  projects: ProjectRecord[]
  tasks: TaskRecord[]
  habits: HabitRecord[]
  skills: SkillRecord[]
  entries: EntryRecord[]
  calendars: CalendarRecord[]
  events: EventRecord[]
  notes: NoteRecord[]
  tags: string[]
  settings: SettingsRecord
  timer: TimerRecord
}

const emptyTimer = (): TimerRecord => ({
  task_id: null,
  project_id: null,
  description: '',
  session_started_at: null,
  segment_started_at: null,
  accumulated_seconds: 0,
})

const data: VaultData = {
  projects: [],
  tasks: [],
  habits: [],
  skills: [],
  entries: [],
  calendars: [],
  events: [],
  notes: [],
  tags: [],
  settings: {},
  timer: emptyTimer(),
}

const files = {
  projects: new Map<string, string>(),
  tasks: new Map<string, string>(),
  habits: new Map<string, string>(),
  skills: new Map<string, string>(),
  calendars: new Map<string, string>(),
  notes: new Map<string, string>(),
}

let root = ''
let loaded = false
let entrySeconds = new Map<string, number>()

const paths = {
  projects: (): string => path.join(root, 'Projects'),
  tasks: (): string => path.join(root, 'Tasks'),
  habits: (): string => path.join(root, 'Habits'),
  skills: (): string => path.join(root, 'Skills'),
  notes: (): string => path.join(root, 'Notes'),
  time: (): string => path.join(root, 'Time'),
  calendars: (): string => path.join(root, 'Calendars'),
  events: (): string => path.join(root, 'Events'),
  service: (): string => path.join(root, '.mangostep'),
  settings: (): string => path.join(root, '.mangostep', 'settings.json'),
  timer: (): string => path.join(root, '.mangostep', 'timer.json'),
  tags: (): string => path.join(root, 'Tags.md'),
}

const normalizeFolder = (value: unknown): string =>
  asString(value)
    .trim()
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '.' && part !== '..')
    .join('/')
    .slice(0, 160)

const folderDir = (folder: string): string =>
  folder ? path.join(paths.notes(), ...folder.split('/')) : paths.notes()

const listNoteFiles = (): string[] => {
  const result: string[] = []
  const walk = (dir: string): void => {
    let entries: fs.Dirent[] = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && entry.name.endsWith('.md')) result.push(full)
    }
  }
  walk(paths.notes())
  return result
}

const ensureDirs = (): void => {
  for (const dir of [
    paths.projects(),
    paths.tasks(),
    paths.habits(),
    paths.skills(),
    paths.notes(),
    paths.time(),
    paths.calendars(),
    paths.events(),
    paths.service(),
  ]) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

export const initVault = (rootPath: string): void => {
  root = rootPath
  loaded = false
  ensureDirs()
}

export const vaultRoot = (): string => root

export const vaultExists = (rootPath: string): boolean =>
  fs.existsSync(path.join(rootPath, '.mangostep', 'initialized')) ||
  fs.existsSync(path.join(rootPath, 'Tags.md'))

export const markInitialized = (): void => {
  fs.mkdirSync(paths.service(), { recursive: true })
  fs.writeFileSync(path.join(paths.service(), 'initialized'), '1\n')
}

const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

const writeJson = (file: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
}

const projectMap = (): Map<string, ProjectRecord> =>
  new Map(data.projects.map((project) => [project.id, project]))

const taskMap = (): Map<string, TaskRecord> => new Map(data.tasks.map((task) => [task.id, task]))

const calendarMap = (): Map<string, CalendarRecord> =>
  new Map(data.calendars.map((calendar) => [calendar.id, calendar]))

const rebuildEntrySeconds = (): void => {
  entrySeconds = new Map()
  for (const entry of data.entries) {
    if (!entry.task_id) continue
    entrySeconds.set(entry.task_id, (entrySeconds.get(entry.task_id) ?? 0) + entry.duration_seconds)
  }
}

const toProject = (project: ProjectRecord): Project => ({
  ...project,
  task_count: data.tasks.filter((task) => task.project_id === project.id).length,
})

const toSkill = (skill: SkillRecord): Skill => ({
  id: skill.id,
  name: skill.name,
  level: skill.level,
  target: skill.target,
  color: skill.color,
  created_at: skill.created_at,
  updated_at: skill.updated_at,
})

const toHabit = (habit: HabitRecord): Habit => ({
  id: habit.id,
  name: habit.name,
  color: habit.color,
  target_per_week: habit.target_per_week,
  skillId: habit.skill_id ?? undefined,
  completed_days: [...habit.completed_days],
  created_at: habit.created_at,
  updated_at: habit.updated_at,
})

const tagId = (name: string): string => `tag:${slugify(name)}`

const toTag = (name: string): Tag => ({ id: tagId(name), name })

const toTask = (task: TaskRecord): Task => {
  const project = task.project_id
    ? data.projects.find((item) => item.id === task.project_id)
    : undefined
  return {
    id: task.id,
    project_id: task.project_id,
    sprint_id: task.sprint_id,
    title: task.title,
    notes: task.notes,
    note_md: task.note_md,
    status: task.status,
    priority: task.priority,
    estimate_minutes: task.estimate_minutes,
    due_at: task.due_at,
    tracked_seconds: entrySeconds.get(task.id) ?? 0,
    created_at: task.created_at,
    updated_at: task.updated_at,
    completed_at: task.completed_at,
    project_name: project?.name ?? null,
    project_color: project?.color ?? null,
    tags: task.tags.map(toTag),
  }
}

const toEntry = (entry: EntryRecord): TimeEntry => {
  const task = entry.task_id ? data.tasks.find((item) => item.id === entry.task_id) : undefined
  const project = entry.project_id
    ? data.projects.find((item) => item.id === entry.project_id)
    : undefined
  return {
    ...entry,
    task_title: task?.title ?? entry.task_title,
    project_name: project?.name ?? entry.project_name,
    project_color: project?.color ?? entry.project_color,
  }
}

const toCalendar = (calendar: CalendarRecord): CalendarSource => ({
  ...calendar,
  event_count: data.events.filter((event) => event.calendar_id === calendar.id).length,
})

const toEvent = (event: EventRecord): CalendarEvent => {
  const calendar = data.calendars.find((item) => item.id === event.calendar_id)
  return {
    ...event,
    calendar_name: calendar?.name ?? 'Календарь',
    calendar_color: calendar?.color ?? '#5B7CFF',
    calendar_kind: calendar?.kind ?? 'local',
  }
}

const taskStatus = (value: unknown): TaskStatus => {
  if (value === 'in_progress' || value === 'done') return value
  return 'backlog'
}

const normalizeProject = (raw: Record<string, unknown>): ProjectRecord | null => {
  const id = asString(raw.id)
  const name = asString(raw.name).trim()
  if (!id || !name) return null
  return {
    id,
    name,
    color: asString(raw.color, '#5B7CFF'),
    archived_at: asNullableString(raw.archived_at),
    created_at: isoDate(raw.created_at),
  }
}

const normalizeTask = (raw: Record<string, unknown>, body: string): TaskRecord | null => {
  const id = asString(raw.id)
  const title = asString(raw.title).trim()
  if (!id || !title) return null
  const noteMd = body.trimEnd() || asNullableString(raw.note_md) || asNullableString(raw.notes)
  return {
    id,
    project_id: asNullableString(raw.project_id),
    sprint_id: asNullableString(raw.sprint_id),
    title,
    notes: asNullableString(raw.notes),
    note_md: noteMd,
    status: taskStatus(raw.status),
    priority: Math.max(1, Math.min(4, asNumber(raw.priority, 3))),
    estimate_minutes: asNullableNumber(raw.estimate_minutes),
    due_at: raw.due_at ? isoDate(raw.due_at) : null,
    created_at: isoDate(raw.created_at),
    updated_at: isoDate(raw.updated_at),
    completed_at: raw.completed_at ? isoDate(raw.completed_at) : null,
    tags: [...new Set(asStringArray(raw.tags).map((tag) => tag.trim()).filter(Boolean))],
  }
}

const normalizeSkill = (raw: Record<string, unknown>): SkillRecord | null => {
  const id = asString(raw.id)
  const name = asString(raw.name).trim()
  if (!id || !name) return null
  const level = Math.max(0, Math.min(100, asNumber(raw.level, 0)))
  const target = Math.max(level, Math.min(100, asNumber(raw.target, 100)))
  return {
    id,
    name,
    level,
    target,
    color: asString(raw.color, '#64748B'),
    created_at: isoDate(raw.created_at),
    updated_at: isoDate(raw.updated_at),
  }
}

const normalizeHabit = (raw: Record<string, unknown>): HabitRecord | null => {
  const id = asString(raw.id)
  const name = asString(raw.name).trim()
  if (!id || !name) return null
  const days = asStringArray(raw.completed_days)
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
  return {
    id,
    name,
    color: asString(raw.color, '#22C55E'),
    target_per_week: Math.max(1, Math.min(7, asNumber(raw.target_per_week, 7))),
    skill_id: asNullableString(raw.skill_id),
    completed_days: [...new Set(days)].sort(),
    created_at: isoDate(raw.created_at),
    updated_at: isoDate(raw.updated_at),
  }
}

const normalizeEntry = (raw: Record<string, unknown>): EntryRecord | null => {
  const id = asString(raw.id)
  const started = asString(raw.started_at)
  const ended = asString(raw.ended_at)
  if (!id || !started || !ended) return null
  return {
    id,
    task_id: asNullableString(raw.task_id),
    project_id: asNullableString(raw.project_id),
    description: asString(raw.description),
    started_at: isoDate(started),
    ended_at: isoDate(ended),
    duration_seconds: Math.max(0, Math.round(asNumber(raw.duration_seconds, 0))),
    billable: asBoolean(raw.billable),
    source: asString(raw.source, 'manual'),
    task_title: asNullableString(raw.task_title),
    project_name: asNullableString(raw.project_name),
    project_color: asNullableString(raw.project_color),
  }
}

const normalizeCalendar = (raw: Record<string, unknown>): CalendarRecord | null => {
  const id = asString(raw.id)
  const name = asString(raw.name).trim()
  if (!id || !name) return null
  return {
    id,
    name,
    color: asString(raw.color, '#5B7CFF'),
    kind: raw.kind === 'ical' ? 'ical' : 'local',
    ical_url: asNullableString(raw.ical_url),
    sync_enabled: asBoolean(raw.sync_enabled, true),
    last_synced_at: asNullableString(raw.last_synced_at),
    last_error: asNullableString(raw.last_error),
    created_at: isoDate(raw.created_at),
  }
}

const normalizeEvent = (raw: Record<string, unknown>): EventRecord | null => {
  const id = asString(raw.id)
  const calendarId = asString(raw.calendar_id)
  const starts = asString(raw.starts_at)
  const ends = asString(raw.ends_at)
  if (!id || !calendarId || !starts || !ends) return null
  return {
    id,
    calendar_id: calendarId,
    uid: asNullableString(raw.uid),
    title: asString(raw.title, 'Без названия'),
    description: asNullableString(raw.description),
    location: asNullableString(raw.location),
    starts_at: isoDate(starts),
    ends_at: isoDate(ends),
    all_day: asBoolean(raw.all_day),
    color: asNullableString(raw.color),
    status: asString(raw.status, 'confirmed'),
    task_id: asNullableString(raw.task_id),
    synced_at: asNullableString(raw.synced_at),
    created_at: isoDate(raw.created_at),
    updated_at: isoDate(raw.updated_at),
  }
}

const normalizeNote = (raw: Record<string, unknown>, body: string): NoteRecord | null => {
  const id = asString(raw.id)
  if (!id) return null
  return {
    id,
    title: asString(raw.title).trim() || titleFromBody(body),
    body_md: body.trimEnd(),
    pinned: asBoolean(raw.pinned),
    folder: normalizeFolder(raw.folder),
    created_at: isoDate(raw.created_at),
    updated_at: isoDate(raw.updated_at),
  }
}

const load = (): void => {
  data.projects = []
  data.tasks = []
  data.habits = []
  data.skills = []
  data.entries = []
  data.calendars = []
  data.events = []
  data.notes = []
  data.tags = []
  data.settings = {}
  data.timer = emptyTimer()
  files.projects.clear()
  files.tasks.clear()
  files.habits.clear()
  files.skills.clear()
  files.calendars.clear()
  files.notes.clear()

  for (const file of listMarkdown(paths.projects())) {
    const doc = readDoc(file)
    if (!doc) continue
    const project = normalizeProject(doc.data)
    if (!project) continue
    data.projects.push(project)
    files.projects.set(project.id, file)
  }

  for (const file of listMarkdown(paths.tasks())) {
    const doc = readDoc(file)
    if (!doc) continue
    const task = normalizeTask(doc.data, doc.body)
    if (!task) continue
    data.tasks.push(task)
    files.tasks.set(task.id, file)
  }

  for (const file of listMarkdown(paths.habits())) {
    const doc = readDoc(file)
    if (!doc) continue
    const habit = normalizeHabit(doc.data)
    if (!habit) continue
    data.habits.push(habit)
    files.habits.set(habit.id, file)
  }

  for (const file of listMarkdown(paths.skills())) {
    const doc = readDoc(file)
    if (!doc) continue
    const skill = normalizeSkill(doc.data)
    if (!skill) continue
    data.skills.push(skill)
    files.skills.set(skill.id, file)
  }

  for (const file of listMarkdown(paths.calendars())) {
    const doc = readDoc(file)
    if (!doc) continue
    const calendar = normalizeCalendar(doc.data)
    if (!calendar) continue
    data.calendars.push(calendar)
    files.calendars.set(calendar.id, file)
  }

  for (const file of listNoteFiles()) {
    const doc = readDoc(file)
    if (!doc) continue
    const note = normalizeNote(doc.data, doc.body)
    if (!note) continue
    const relative = path.relative(paths.notes(), path.dirname(file))
    note.folder = relative ? relative.split(path.sep).join('/') : ''
    data.notes.push(note)
    files.notes.set(note.id, file)
  }

  for (const file of listMarkdown(paths.time())) {
    const doc = readDoc(file)
    if (!doc) continue
    for (const raw of asRecordArray(doc.data.entries)) {
      const entry = normalizeEntry(raw)
      if (entry) data.entries.push(entry)
    }
  }

  for (const file of listMarkdown(paths.events())) {
    const doc = readDoc(file)
    if (!doc) continue
    for (const raw of asRecordArray(doc.data.events)) {
      const event = normalizeEvent(raw)
      if (event) data.events.push(event)
    }
  }

  const tagsDoc = readDoc(paths.tags())
  if (tagsDoc) {
    data.tags = [...new Set(asStringArray(tagsDoc.data.tags).map((tag) => tag.trim()).filter(Boolean))]
  }
  for (const task of data.tasks) {
    for (const tag of task.tags) {
      if (!data.tags.includes(tag)) data.tags.push(tag)
    }
  }

  data.settings = readJson<SettingsRecord>(paths.settings(), {})
  data.timer = { ...emptyTimer(), ...readJson<Partial<TimerRecord>>(paths.timer(), {}) }

  data.projects.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.habits.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.skills.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.calendars.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.notes.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updated_at.localeCompare(a.updated_at)
  })
  data.entries.sort((a, b) => a.started_at.localeCompare(b.started_at))
  data.events.sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  rebuildEntrySeconds()
  loaded = true
}

const ensure = (): void => {
  if (!loaded) load()
}

const writeProject = (project: ProjectRecord): void => {
  const file = files.projects.get(project.id) ?? path.join(paths.projects(), fileNameFor(project.name, project.id, 'project'))
  files.projects.set(project.id, file)
  writeDoc(file, {
    id: project.id,
    type: 'project',
    name: project.name,
    color: project.color,
    archived_at: project.archived_at,
    created_at: project.created_at,
  })
}

const writeTask = (task: TaskRecord): void => {
  const file = files.tasks.get(task.id) ?? path.join(paths.tasks(), fileNameFor(task.title, task.id, 'task'))
  files.tasks.set(task.id, file)
  writeDoc(
    file,
    {
      id: task.id,
      type: 'task',
      title: task.title,
      project_id: task.project_id,
      project: data.projects.find((project) => project.id === task.project_id)?.name ?? null,
      sprint_id: task.sprint_id,
      status: task.status,
      priority: task.priority,
      estimate_minutes: task.estimate_minutes,
      due_at: task.due_at,
      tags: task.tags,
      created_at: task.created_at,
      updated_at: task.updated_at,
      completed_at: task.completed_at,
    },
    task.note_md ?? '',
  )
}

const writeSkill = (skill: SkillRecord): void => {
  const file =
    files.skills.get(skill.id) ??
    path.join(paths.skills(), fileNameFor(skill.name, skill.id, 'skill'))
  files.skills.set(skill.id, file)
  writeDoc(file, {
    id: skill.id,
    type: 'skill',
    name: skill.name,
    level: skill.level,
    target: skill.target,
    color: skill.color,
    created_at: skill.created_at,
    updated_at: skill.updated_at,
  })
}

const writeHabit = (habit: HabitRecord): void => {
  const file =
    files.habits.get(habit.id) ??
    path.join(paths.habits(), fileNameFor(habit.name, habit.id, 'habit'))
  files.habits.set(habit.id, file)
  writeDoc(file, {
    id: habit.id,
    type: 'habit',
    name: habit.name,
    color: habit.color,
    target_per_week: habit.target_per_week,
    skill_id: habit.skill_id,
    completed_days: habit.completed_days,
    created_at: habit.created_at,
    updated_at: habit.updated_at,
  })
}

const writeCalendar = (calendar: CalendarRecord): void => {
  const file = files.calendars.get(calendar.id) ?? path.join(paths.calendars(), fileNameFor(calendar.name, calendar.id, 'calendar'))
  files.calendars.set(calendar.id, file)
  writeDoc(file, {
    id: calendar.id,
    type: 'calendar',
    name: calendar.name,
    color: calendar.color,
    kind: calendar.kind,
    ical_url: calendar.ical_url,
    sync_enabled: calendar.sync_enabled,
    last_synced_at: calendar.last_synced_at,
    last_error: calendar.last_error,
    created_at: calendar.created_at,
  })
}

const writeNote = (note: NoteRecord): void => {
  const current = files.notes.get(note.id)
  const name = current ? path.basename(current) : fileNameFor(note.title, note.id, 'note')
  const file = path.join(folderDir(note.folder), name)
  if (current && current !== file) removeFile(current)
  files.notes.set(note.id, file)
  writeDoc(
    file,
    {
      id: note.id,
      type: 'note',
      title: note.title,
      pinned: note.pinned,
      folder: note.folder || null,
      created_at: note.created_at,
      updated_at: note.updated_at,
    },
    note.body_md,
  )
}

const dayFile = (day: string): string => path.join(paths.time(), `${day}.md`)

const escapeCell = (value: string): string => value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')

const timeLabel = (iso: string): string =>
  new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

const durationLabel = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`
  if (minutes > 0) return `${minutes} мин`
  return `${seconds} с`
}

const writeEntryDay = (day: string): void => {
  const entries = data.entries
    .filter((entry) => localDayKey(entry.started_at) === day)
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
  const file = dayFile(day)
  if (entries.length === 0) {
    removeFile(file)
    return
  }
  const rows = entries
    .map((entry) => {
      const resolved = toEntry(entry)
      return `| ${timeLabel(resolved.started_at)} | ${timeLabel(resolved.ended_at)} | ${escapeCell(resolved.task_title ?? resolved.description)} | ${escapeCell(resolved.project_name ?? 'Без проекта')} | ${durationLabel(resolved.duration_seconds)} |`
    })
    .join('\n')
  const body = `# ${day}\n\n| Начало | Конец | Задача | Проект | Время |\n| --- | --- | --- | --- | --- |\n${rows}\n`
  writeDoc(
    file,
    {
      type: 'time-entries',
      date: day,
      entries: entries.map((entry) => ({
        id: entry.id,
        task_id: entry.task_id,
        project_id: entry.project_id,
        description: entry.description,
        started_at: entry.started_at,
        ended_at: entry.ended_at,
        duration_seconds: entry.duration_seconds,
        billable: entry.billable,
        source: entry.source,
        task_title: entry.task_title,
        project_name: entry.project_name,
        project_color: entry.project_color,
      })),
    },
    body,
  )
}

const rewriteEntryDays = (days: Iterable<string>): void => {
  for (const day of new Set(days)) writeEntryDay(day)
}

const eventDayFile = (day: string): string => path.join(paths.events(), `${day}.md`)

const writeEventDay = (day: string): void => {
  const events = data.events
    .filter((event) => localDayKey(event.starts_at) === day)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const file = eventDayFile(day)
  if (events.length === 0) {
    removeFile(file)
    return
  }
  const body = `# ${day}\n\n${events
    .map((event) => {
      const resolved = toEvent(event)
      const when = resolved.all_day
        ? 'весь день'
        : `${timeLabel(resolved.starts_at)} — ${timeLabel(resolved.ends_at)}`
      const location = resolved.location ? ` · ${resolved.location}` : ''
      return `- **${when}** ${resolved.title} · ${resolved.calendar_name}${location}`
    })
    .join('\n')}\n`
  writeDoc(
    file,
    {
      type: 'calendar-events',
      date: day,
      events: events.map((event) => ({
        id: event.id,
        calendar_id: event.calendar_id,
        uid: event.uid,
        title: event.title,
        description: event.description,
        location: event.location,
        starts_at: event.starts_at,
        ends_at: event.ends_at,
        all_day: event.all_day,
        color: event.color,
        status: event.status,
        task_id: event.task_id,
        synced_at: event.synced_at,
        created_at: event.created_at,
        updated_at: event.updated_at,
      })),
    },
    body,
  )
}

const rewriteEventDays = (days: Iterable<string>): void => {
  for (const day of new Set(days)) writeEventDay(day)
}

const writeTags = (): void => {
  writeDoc(paths.tags(), {
    type: 'tags',
    tags: [...new Set(data.tags)].sort((a, b) => a.localeCompare(b)),
  })
}

const saveTimer = (): void => {
  writeJson(paths.timer(), data.timer)
}

const activeTimer = (): TimerStateView => {
  ensure()
  const task = data.timer.task_id
    ? data.tasks.find((item) => item.id === data.timer.task_id)
    : undefined
  const project = data.timer.project_id
    ? data.projects.find((item) => item.id === data.timer.project_id)
    : undefined
  const segment = data.timer.segment_started_at
    ? Math.max(0, (Date.now() - new Date(data.timer.segment_started_at).getTime()) / 1000)
    : 0
  const elapsed = Math.floor(data.timer.accumulated_seconds + segment)
  return {
    task_id: data.timer.task_id,
    project_id: data.timer.project_id,
    description: data.timer.description,
    session_started_at: data.timer.session_started_at,
    segment_started_at: data.timer.segment_started_at,
    accumulated_seconds: data.timer.accumulated_seconds,
    task_title: task?.title ?? null,
    project_name: project?.name ?? null,
    project_color: project?.color ?? null,
    elapsed_seconds: elapsed,
    is_running: Boolean(data.timer.segment_started_at),
    is_paused: Boolean(data.timer.task_id) && !data.timer.segment_started_at,
  }
}

const clearTimer = (): void => {
  data.timer = emptyTimer()
  saveTimer()
}

const startOfDay = (date: Date): Date => {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

const startOfWeek = (date: Date): Date => {
  const copy = startOfDay(date)
  const offset = (copy.getDay() + 6) % 7
  copy.setDate(copy.getDate() - offset)
  return copy
}

const startOfMonth = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), 1)

const previousDay = (date: Date): Date => {
  const copy = new Date(date)
  copy.setDate(copy.getDate() - 1)
  return copy
}

const titleFromBody = (body: string): string => {
  const line = body
    .split('\n')
    .map((row) => row.replace(/^#+\s*/, '').trim())
    .find((row) => row.length > 0)
  return (line ?? 'Без названия').slice(0, 160)
}

export const importRecords = (input: {
  projects: Record<string, unknown>[]
  tasks: Record<string, unknown>[]
  entries: Record<string, unknown>[]
  calendars: Record<string, unknown>[]
  events: Record<string, unknown>[]
  notes: Record<string, unknown>[]
  tags: string[]
  settings: SettingsRecord
  timer: Partial<TimerRecord> | null
}): void => {
  root = root
  ensureDirs()
  data.projects = input.projects.map(normalizeProject).filter((item): item is ProjectRecord => Boolean(item))
  data.tasks = input.tasks
    .map((raw) => normalizeTask(raw, asString(raw.note_md) || asString(raw.notes)))
    .filter((item): item is TaskRecord => Boolean(item))
  data.calendars = input.calendars.map(normalizeCalendar).filter((item): item is CalendarRecord => Boolean(item))
  data.events = input.events.map(normalizeEvent).filter((item): item is EventRecord => Boolean(item))
  data.notes = input.notes
    .map((raw) => normalizeNote(raw, asString(raw.body_md)))
    .filter((item): item is NoteRecord => Boolean(item))
  data.entries = input.entries.map(normalizeEntry).filter((item): item is EntryRecord => Boolean(item))
  data.tags = [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))]
  for (const task of data.tasks) {
    for (const tag of task.tags) if (!data.tags.includes(tag)) data.tags.push(tag)
  }
  data.settings = input.settings
  data.timer = { ...emptyTimer(), ...(input.timer ?? {}) }

  data.projects.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.habits.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.skills.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.calendars.sort((a, b) => a.created_at.localeCompare(b.created_at))
  data.notes.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updated_at.localeCompare(a.updated_at)
  })
  data.entries.sort((a, b) => a.started_at.localeCompare(b.started_at))
  data.events.sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  rebuildEntrySeconds()
  loaded = true

  for (const project of data.projects) writeProject(project)
  for (const task of data.tasks) writeTask(task)
  for (const calendar of data.calendars) writeCalendar(calendar)
  for (const note of data.notes) writeNote(note)
  writeTags()
  rewriteEntryDays(data.entries.map((entry) => localDayKey(entry.started_at)))
  rewriteEventDays(data.events.map((event) => localDayKey(event.starts_at)))
  writeJson(paths.settings(), data.settings)
  saveTimer()
  markInitialized()
}

export const listProjects = async (): Promise<Project[]> => {
  ensure()
  return data.projects.map(toProject)
}

export const createProject = async (input: CreateProjectInput): Promise<Project> => {
  ensure()
  const project: ProjectRecord = {
    id: randomUUID(),
    name: input.name.trim(),
    color: input.color ?? '#5B7CFF',
    archived_at: null,
    created_at: isoNow(),
  }
  data.projects.push(project)
  writeProject(project)
  return toProject(project)
}

export const deleteProject = async (id: string): Promise<void> => {
  ensure()
  removeFile(files.projects.get(id) ?? '')
  files.projects.delete(id)
  data.projects = data.projects.filter((project) => project.id !== id)
  const affected = new Set<string>()
  for (const task of data.tasks) {
    if (task.project_id !== id) continue
    task.project_id = null
    task.updated_at = isoNow()
    writeTask(task)
  }
  for (const entry of data.entries) {
    if (entry.project_id !== id) continue
    entry.project_id = null
    entry.project_name = null
    entry.project_color = null
    affected.add(localDayKey(entry.started_at))
  }
  if (data.timer.project_id === id) {
    data.timer.project_id = null
    saveTimer()
  }
  rewriteEntryDays(affected)
}

export const listTags = async (): Promise<Tag[]> => {
  ensure()
  const all = new Set(data.tags)
  for (const task of data.tasks) for (const tag of task.tags) all.add(tag)
  return [...all].sort((a, b) => a.localeCompare(b)).map(toTag)
}

export const createTag = async (name: string): Promise<Tag> => {
  ensure()
  const value = name.trim()
  if (!value) throw new Error('Введите название тега')
  if (!data.tags.includes(value)) {
    data.tags.push(value)
    writeTags()
  }
  return toTag(value)
}

export const listSkills = async (): Promise<Skill[]> => {
  ensure()
  return data.skills.map(toSkill)
}

export const createSkill = async (input: CreateSkillInput): Promise<Skill> => {
  ensure()
  const now = isoNow()
  const level = Math.max(0, Math.min(100, input.level ?? 0))
  const skill: SkillRecord = {
    id: randomUUID(),
    name: input.name.trim(),
    level,
    target: Math.max(level, Math.min(100, input.target ?? 100)),
    color: input.color ?? '#64748B',
    created_at: now,
    updated_at: now,
  }
  data.skills.push(skill)
  writeSkill(skill)
  return toSkill(skill)
}

export const updateSkill = async (input: UpdateSkillInput): Promise<Skill> => {
  ensure()
  const skill = data.skills.find((item) => item.id === input.id)
  if (!skill) throw new Error('Навык не найден')
  if (input.name !== undefined) skill.name = input.name.trim()
  if (input.color !== undefined) skill.color = input.color
  if (input.level !== undefined) skill.level = Math.max(0, Math.min(100, input.level))
  if (input.target !== undefined) skill.target = Math.max(1, Math.min(100, input.target))
  skill.target = Math.max(skill.target, skill.level)
  skill.updated_at = isoNow()
  writeSkill(skill)
  return toSkill(skill)
}

export const deleteSkill = async (id: string): Promise<void> => {
  ensure()
  removeFile(files.skills.get(id) ?? '')
  files.skills.delete(id)
  data.skills = data.skills.filter((skill) => skill.id !== id)
  const now = isoNow()
  for (const habit of data.habits) {
    if (habit.skill_id !== id) continue
    habit.skill_id = null
    habit.updated_at = now
    writeHabit(habit)
  }
}

export const listHabits = async (): Promise<Habit[]> => {
  ensure()
  return data.habits.map(toHabit)
}

export const createHabit = async (input: CreateHabitInput): Promise<Habit> => {
  ensure()
  const now = isoNow()
  const habit: HabitRecord = {
    id: randomUUID(),
    name: input.name.trim(),
    color: input.color ?? '#22C55E',
    target_per_week: Math.max(1, Math.min(7, input.targetPerWeek ?? 7)),
    skill_id: input.skillId ?? null,
    completed_days: [],
    created_at: now,
    updated_at: now,
  }
  data.habits.push(habit)
  writeHabit(habit)
  return toHabit(habit)
}

export const updateHabit = async (input: UpdateHabitInput): Promise<Habit> => {
  ensure()
  const habit = data.habits.find((item) => item.id === input.id)
  if (!habit) throw new Error('Привычка не найдена')
  if (input.name !== undefined) habit.name = input.name.trim()
  if (input.color !== undefined) habit.color = input.color
  if (input.targetPerWeek !== undefined) {
    habit.target_per_week = Math.max(1, Math.min(7, input.targetPerWeek))
  }
  if (input.skillId !== undefined) habit.skill_id = input.skillId || null
  habit.updated_at = isoNow()
  writeHabit(habit)
  return toHabit(habit)
}

export const deleteHabit = async (id: string): Promise<void> => {
  ensure()
  removeFile(files.habits.get(id) ?? '')
  files.habits.delete(id)
  data.habits = data.habits.filter((habit) => habit.id !== id)
}

export const toggleHabitDay = async (id: string, day: string): Promise<Habit> => {
  ensure()
  const habit = data.habits.find((item) => item.id === id)
  if (!habit) throw new Error('Привычка не найдена')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Некорректная дата')
  habit.completed_days = habit.completed_days.includes(day)
    ? habit.completed_days.filter((item) => item !== day)
    : [...habit.completed_days, day].sort()
  habit.updated_at = isoNow()
  writeHabit(habit)
  return toHabit(habit)
}

export const listTasks = async (filter?: TaskFilter): Promise<Task[]> => {
  ensure()
  const result = data.tasks.filter((task) => {
    if (filter?.status && filter.status !== 'all' && task.status !== filter.status) return false
    if (filter?.projectId !== undefined) {
      if (filter.projectId === null && task.project_id !== null) return false
      if (filter.projectId !== null && task.project_id !== filter.projectId) return false
    }
    return true
  })
  const order: Record<TaskStatus, number> = { in_progress: 0, backlog: 1, done: 2 }
  return result
    .sort((a, b) => {
      const status = order[a.status] - order[b.status]
      if (status !== 0) return status
      if (a.priority !== b.priority) return a.priority - b.priority
      return b.created_at.localeCompare(a.created_at)
    })
    .map(toTask)
}

export const getTask = async (id: string): Promise<Task> => {
  ensure()
  const task = data.tasks.find((item) => item.id === id)
  if (!task) throw new Error('Задача не найдена')
  return toTask(task)
}

const namesForTagIds = (ids: string[]): string[] =>
  ids
    .map((id) => {
      const stored = data.tags.find((tag) => tagId(tag) === id)
      if (stored) return stored
      const fromTask = data.tasks.flatMap((task) => task.tags).find((tag) => tagId(tag) === id)
      return fromTask
    })
    .filter((tag): tag is string => Boolean(tag))

export const createTask = async (input: CreateTaskInput): Promise<Task> => {
  ensure()
  const now = isoNow()
  const task: TaskRecord = {
    id: randomUUID(),
    project_id: input.projectId ?? null,
    sprint_id: null,
    title: input.title.trim(),
    notes: input.notes ?? null,
    note_md: input.noteMd ?? null,
    status: 'backlog',
    priority: input.priority ?? 3,
    estimate_minutes: input.estimateMinutes ?? null,
    due_at: input.dueAt ? new Date(input.dueAt).toISOString() : null,
    created_at: now,
    updated_at: now,
    completed_at: null,
    tags: input.tagIds?.length ? namesForTagIds(input.tagIds) : [],
  }
  data.tasks.push(task)
  writeTask(task)
  return toTask(task)
}

export const updateTask = async (input: UpdateTaskInput): Promise<Task> => {
  ensure()
  const task = data.tasks.find((item) => item.id === input.id)
  if (!task) throw new Error('Задача не найдена')
  if (input.title !== undefined) task.title = input.title.trim()
  if (input.projectId !== undefined) task.project_id = input.projectId
  if (input.notes !== undefined) task.notes = input.notes
  if (input.noteMd !== undefined) task.note_md = input.noteMd
  if (input.status !== undefined) task.status = input.status
  if (input.priority !== undefined) task.priority = input.priority
  if (input.estimateMinutes !== undefined) task.estimate_minutes = input.estimateMinutes
  if (input.dueAt !== undefined) task.due_at = input.dueAt ? new Date(input.dueAt).toISOString() : null
  if (input.tagIds !== undefined) task.tags = namesForTagIds(input.tagIds)
  task.completed_at = task.status === 'done' ? (task.completed_at ?? isoNow()) : null
  task.updated_at = isoNow()
  writeTask(task)
  return toTask(task)
}

export const toggleTaskDone = async (id: string): Promise<Task> => {
  const task = await getTask(id)
  return updateTask({ id, status: task.status === 'done' ? 'backlog' : 'done' })
}

export const deleteTask = async (id: string): Promise<void> => {
  ensure()
  removeFile(files.tasks.get(id) ?? '')
  files.tasks.delete(id)
  data.tasks = data.tasks.filter((task) => task.id !== id)
  const affected = new Set<string>()
  for (const entry of data.entries) {
    if (entry.task_id !== id) continue
    entry.task_id = null
    entry.task_title = null
    affected.add(localDayKey(entry.started_at))
  }
  if (data.timer.task_id === id) clearTimer()
  rewriteEntryDays(affected)
  rebuildEntrySeconds()
}

export const getTimerState = async (): Promise<TimerStateView> => activeTimer()

export const startTimer = async (taskId: string, description?: string): Promise<TimerStateView> => {
  ensure()
  if (data.timer.segment_started_at) throw new Error('Таймер уже запущен')
  if (data.timer.task_id && !data.timer.segment_started_at) {
    if (data.timer.task_id === taskId) {
      data.timer.segment_started_at = isoNow()
      if (description !== undefined) data.timer.description = description
      saveTimer()
      return activeTimer()
    }
    await stopTimer()
  }
  const task = data.tasks.find((item) => item.id === taskId)
  if (!task) throw new Error('Задача не найдена')
  const now = isoNow()
  data.timer = {
    task_id: taskId,
    project_id: task.project_id,
    description: description?.trim() || task.title,
    session_started_at: now,
    segment_started_at: now,
    accumulated_seconds: 0,
  }
  saveTimer()
  return activeTimer()
}

export const pauseTimer = async (): Promise<TimerStateView> => {
  ensure()
  if (data.timer.segment_started_at) {
    data.timer.accumulated_seconds += Math.max(
      0,
      Math.floor((Date.now() - new Date(data.timer.segment_started_at).getTime()) / 1000),
    )
    data.timer.segment_started_at = null
    saveTimer()
  }
  return activeTimer()
}

export const resumeTimer = async (): Promise<TimerStateView> => {
  ensure()
  if (data.timer.task_id && !data.timer.segment_started_at) {
    data.timer.segment_started_at = isoNow()
    saveTimer()
  }
  return activeTimer()
}

export const stopTimer = async (): Promise<TimeEntry | null> => {
  ensure()
  const task = data.timer.task_id
    ? data.tasks.find((item) => item.id === data.timer.task_id)
    : undefined
  if (!data.timer.task_id) {
    clearTimer()
    return null
  }
  const segment = data.timer.segment_started_at
    ? Math.max(0, Math.floor((Date.now() - new Date(data.timer.segment_started_at).getTime()) / 1000))
    : 0
  const total = data.timer.accumulated_seconds + segment
  const project = data.timer.project_id
    ? data.projects.find((item) => item.id === data.timer.project_id)
    : undefined
  const sessionStart = data.timer.session_started_at
  const description = data.timer.description
  const taskId = data.timer.task_id
  const projectId = data.timer.project_id
  clearTimer()
  if (total < 1) return null
  const ended = new Date()
  const started = sessionStart
    ? new Date(sessionStart)
    : new Date(ended.getTime() - total * 1000)
  const entry: EntryRecord = {
    id: randomUUID(),
    task_id: taskId,
    project_id: projectId,
    description,
    started_at: started.toISOString(),
    ended_at: ended.toISOString(),
    duration_seconds: total,
    billable: false,
    source: 'timer',
    task_title: task?.title ?? null,
    project_name: project?.name ?? null,
    project_color: project?.color ?? null,
  }
  data.entries.push(entry)
  rebuildEntrySeconds()
  writeEntryDay(localDayKey(entry.started_at))
  return toEntry(entry)
}

export const toggleTimer = async (): Promise<TimerStateView | TimeEntry | null> => {
  ensure()
  if (data.timer.task_id) return stopTimer()
  const task = [...data.tasks]
    .filter((item) => item.status !== 'done')
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
  if (!task) throw new Error('Сначала создайте задачу')
  return startTimer(task.id)
}

export const listEntries = async (from: string, to: string): Promise<TimeEntry[]> => {
  ensure()
  const start = new Date(from).getTime()
  const end = new Date(to).getTime()
  return data.entries
    .filter((entry) => {
      const time = new Date(entry.started_at).getTime()
      return time >= start && time < end
    })
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
    .slice(0, 1000)
    .map(toEntry)
}

export const getEntry = async (id: string): Promise<TimeEntry> => {
  ensure()
  const entry = data.entries.find((item) => item.id === id)
  if (!entry) throw new Error('Запись не найдена')
  return toEntry(entry)
}

export const createEntry = async (input: CreateEntryInput): Promise<TimeEntry> => {
  ensure()
  const started = new Date(input.startedAt)
  const ended = new Date(input.endedAt)
  if (Number.isNaN(started.getTime()) || Number.isNaN(ended.getTime())) {
    throw new Error('Некорректная дата')
  }
  if (ended <= started) throw new Error('Время окончания должно быть позже начала')
  const task = input.taskId ? data.tasks.find((item) => item.id === input.taskId) : undefined
  if (input.taskId && !task) throw new Error('Задача не найдена')
  const projectId = input.taskId ? (task?.project_id ?? null) : (input.projectId ?? null)
  const project = projectId ? data.projects.find((item) => item.id === projectId) : undefined
  const description = input.description?.trim() || task?.title || ''
  const duration = Math.max(1, Math.round((ended.getTime() - started.getTime()) / 1000))
  const entry: EntryRecord = {
    id: randomUUID(),
    task_id: input.taskId ?? null,
    project_id: projectId,
    description,
    started_at: started.toISOString(),
    ended_at: ended.toISOString(),
    duration_seconds: duration,
    billable: input.billable ?? false,
    source: 'manual',
    task_title: task?.title ?? null,
    project_name: project?.name ?? null,
    project_color: project?.color ?? null,
  }
  data.entries.push(entry)
  rebuildEntrySeconds()
  writeEntryDay(localDayKey(entry.started_at))
  return toEntry(entry)
}

export const deleteEntry = async (id: string): Promise<void> => {
  ensure()
  const entry = data.entries.find((item) => item.id === id)
  if (!entry) return
  data.entries = data.entries.filter((item) => item.id !== id)
  rebuildEntrySeconds()
  writeEntryDay(localDayKey(entry.started_at))
}

export const getSummary = async (): Promise<StatsSummary> => {
  ensure()
  const now = new Date()
  const today = startOfDay(now)
  const week = startOfWeek(now)
  const month = startOfMonth(now)
  const thirtyDaysAgo = startOfDay(new Date(now.getTime() - 29 * 86_400_000))
  let todaySeconds = 0
  let weekSeconds = 0
  let monthSeconds = 0
  let monthEntries = 0
  const activeDays = new Set<string>()
  const byDay = new Map<string, number>()
  for (const entry of data.entries) {
    const started = new Date(entry.started_at)
    if (started < thirtyDaysAgo) continue
    const duration = entry.duration_seconds
    if (started >= today) todaySeconds += duration
    if (started >= week) weekSeconds += duration
    if (started >= month) {
      monthSeconds += duration
      monthEntries += 1
    }
    const key = localDayKey(started)
    activeDays.add(key)
    byDay.set(key, (byDay.get(key) ?? 0) + duration)
  }
  return {
    today_seconds: todaySeconds,
    week_seconds: weekSeconds,
    month_seconds: monthSeconds,
    entries_count: monthEntries,
    active_days: activeDays.size,
    average_entry_seconds: monthEntries > 0 ? Math.round(monthSeconds / monthEntries) : 0,
    best_day_seconds: byDay.size > 0 ? Math.max(...byDay.values()) : 0,
  }
}

export const getDaily = async (days: number): Promise<DailyPoint[]> => {
  ensure()
  const now = new Date()
  const from = startOfDay(new Date(now.getTime() - (days - 1) * 86_400_000))
  const buckets = new Map<string, number>()
  for (const entry of data.entries) {
    const started = new Date(entry.started_at)
    if (started < from) continue
    const key = localDayKey(started)
    buckets.set(key, (buckets.get(key) ?? 0) + entry.duration_seconds)
  }
  const result: DailyPoint[] = []
  for (let index = 0; index < days; index++) {
    const date = new Date(from.getTime() + index * 86_400_000)
    const key = localDayKey(date)
    result.push({ day: key, seconds: buckets.get(key) ?? 0 })
  }
  return result
}

export const getStreak = async (): Promise<number> => {
  ensure()
  const now = new Date()
  const from = startOfDay(new Date(now.getTime() - 365 * 86_400_000))
  const days = new Set(
    data.entries
      .filter((entry) => new Date(entry.started_at) >= from)
      .map((entry) => localDayKey(entry.started_at)),
  )
  if (days.size === 0) return 0
  let cursor = startOfDay(now)
  if (!days.has(localDayKey(cursor))) {
    cursor = previousDay(cursor)
    if (!days.has(localDayKey(cursor))) return 0
  }
  let streak = 0
  while (days.has(localDayKey(cursor))) {
    streak += 1
    cursor = previousDay(cursor)
  }
  return streak
}

export const getByProject = async (days: number): Promise<ProjectBreakdown[]> => {
  ensure()
  const now = new Date()
  const from = startOfDay(new Date(now.getTime() - (days - 1) * 86_400_000))
  const map = new Map<string, ProjectBreakdown>()
  for (const entry of data.entries) {
    if (new Date(entry.started_at) < from) continue
    const resolved = toEntry(entry)
    const key = resolved.project_id ?? 'none'
    const row = map.get(key) ?? {
      project_id: resolved.project_id,
      name: resolved.project_name ?? 'Без проекта',
      color: resolved.project_color ?? '#5A6270',
      seconds: 0,
    }
    row.seconds += resolved.duration_seconds
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.seconds - a.seconds)
}

export const getSetting = async <T>(key: string, fallback: T): Promise<T> => {
  ensure()
  const settings = data.settings as Record<string, unknown>
  return (settings[key] as T | undefined) ?? fallback
}

export const setSetting = async (key: string, value: unknown): Promise<void> => {
  ensure()
  if (key === 'week_start') data.settings.week_starts_on = value === 0 ? 0 : 1
  else if (key === 'daily_goal_minutes') data.settings.daily_goal_minutes = Number(value)
  else if (key === 'theme') data.settings.theme = value === 'dark' ? 'dark' : 'light'
  else if (key === 'timezone') data.settings.timezone = String(value)
  else if (key === 'pomodoro_config') data.settings.pomodoro_config = value
  else (data.settings as Record<string, unknown>)[key] = value
  writeJson(paths.settings(), data.settings)
}


export const seedDefaults = async (): Promise<void> => {
  ensure()
  if (data.calendars.length === 0) {
    const calendar: CalendarRecord = {
      id: randomUUID(),
      name: 'MangoStep',
      color: '#5B7CFF',
      kind: 'local',
      ical_url: null,
      sync_enabled: true,
      last_synced_at: null,
      last_error: null,
      created_at: isoNow(),
    }
    data.calendars.push(calendar)
    writeCalendar(calendar)
  }
  if (data.projects.length === 0) {
    const project: ProjectRecord = {
      id: randomUUID(),
      name: 'Личное',
      color: '#5B7CFF',
      archived_at: null,
      created_at: isoNow(),
    }
    data.projects.push(project)
    writeProject(project)
  }
}

export const getSettingsView = async (): Promise<SettingsView> => {
  ensure()
  return {
    timezone: data.settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    weekStartsOn: data.settings.week_starts_on === 0 ? 0 : 1,
    dailyGoalMinutes: data.settings.daily_goal_minutes ?? 360,
    theme: data.settings.theme === 'dark' ? 'dark' : 'light',
    dbMode: 'markdown',
    external: null,
  }
}

const taskNoteId = (taskId: string): string => `task:${taskId}`

const taskNote = (task: TaskRecord): Note => ({
  id: taskNoteId(task.id),
  title: task.title,
  body_md: task.note_md ?? '',
  pinned: false,
  folder: '',
  created_at: task.created_at,
  updated_at: task.updated_at,
})

const taskNotes = (): Note[] =>
  data.tasks
    .filter((task) => Boolean(task.note_md?.trim()))
    .map(taskNote)

export const listNoteFolders = async (): Promise<string[]> => {
  ensure()
  const result: string[] = []
  const walk = (dir: string, prefix: string): void => {
    let entries: fs.Dirent[] = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name
      result.push(relative)
      walk(path.join(dir, entry.name), relative)
    }
  }
  walk(paths.notes(), '')
  return result.sort((a, b) => a.localeCompare(b, 'ru'))
}

export const createNoteFolder = async (name: string): Promise<string> => {
  ensure()
  const clean = normalizeFolder(name)
  if (!clean) throw new Error('Некорректное имя папки')
  const dir = folderDir(clean)
  if (fs.existsSync(dir)) throw new Error('Папка уже существует')
  fs.mkdirSync(dir, { recursive: true })
  return clean
}

export const renameNoteFolder = async (folder: string, name: string): Promise<string> => {
  ensure()
  const from = normalizeFolder(folder)
  const next = normalizeFolder(name)
  if (!from) throw new Error('Нельзя переименовать корневую папку')
  if (!next) throw new Error('Некорректное имя папки')
  if (next.includes('/')) throw new Error('Имя папки не должно содержать /')
  const fromDir = folderDir(from)
  if (!fs.existsSync(fromDir)) throw new Error('Папка не найдена')
  const parent = from.split('/').slice(0, -1).join('/')
  const target = parent ? `${parent}/${next}` : next
  if (target === from) return from
  const targetDir = folderDir(target)
  if (fs.existsSync(targetDir)) throw new Error('Папка с таким именем уже существует')
  fs.renameSync(fromDir, targetDir)

  for (const note of data.notes) {
    if (note.folder !== from && !note.folder.startsWith(`${from}/`)) continue
    const suffix = note.folder.slice(from.length)
    note.folder = `${target}${suffix}`
    const current = files.notes.get(note.id)
    if (current) {
      files.notes.set(note.id, path.join(targetDir, path.relative(fromDir, current)))
    }
  }
  return target
}

export const removeNoteFolder = async (folder: string, recursive = false): Promise<void> => {
  ensure()
  const clean = normalizeFolder(folder)
  if (!clean) throw new Error('Нельзя удалить корневую папку')
  const dir = folderDir(clean)
  if (!fs.existsSync(dir)) return
  const hasVisibleEntries = (folderPath: string): boolean =>
    fs.readdirSync(folderPath, { withFileTypes: true }).some((entry) => {
      if (entry.name.startsWith('.')) return false
      if (entry.isDirectory()) return hasVisibleEntries(path.join(folderPath, entry.name))
      return true
    })
  if (hasVisibleEntries(dir) && !recursive) {
    throw new Error('Папка не пуста — переместите заметки')
  }
  data.notes = data.notes.filter((note) => {
    const inside = note.folder === clean || note.folder.startsWith(`${clean}/`)
    if (inside) files.notes.delete(note.id)
    return !inside
  })
  fs.rmSync(dir, { recursive: true, force: true })
}

export const listNotes = async (): Promise<Note[]> => {
  ensure()
  return [...data.notes.map((note) => ({ ...note })), ...taskNotes()].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updated_at.localeCompare(a.updated_at)
  })
}

export const createNote = async (input: CreateNoteInput): Promise<Note> => {
  ensure()
  const body = input.bodyMd ?? ''
  const now = isoNow()
  const note: NoteRecord = {
    id: randomUUID(),
    title: input.title?.trim() || titleFromBody(body),
    body_md: body,
    pinned: false,
    folder: normalizeFolder(input.folder),
    created_at: now,
    updated_at: now,
  }
  data.notes.push(note)
  writeNote(note)
  return { ...note }
}

export const updateNote = async (input: UpdateNoteInput): Promise<Note> => {
  ensure()
  if (input.id.startsWith('task:')) {
    const task = data.tasks.find((item) => item.id === input.id.slice(5))
    if (!task) throw new Error('Задача не найдена')
    if (input.title !== undefined) task.title = input.title.trim() || task.title
    if (input.bodyMd !== undefined) task.note_md = input.bodyMd.trim() ? input.bodyMd : null
    task.updated_at = isoNow()
    writeTask(task)
    return taskNote(task)
  }
  const note = data.notes.find((item) => item.id === input.id)
  if (!note) throw new Error('Заметка не найдена')
  const body = input.bodyMd !== undefined ? input.bodyMd : note.body_md
  note.body_md = body
  note.title =
    input.title !== undefined
      ? input.title.trim() || titleFromBody(body)
      : note.title || titleFromBody(body)
  if (input.pinned !== undefined) note.pinned = input.pinned
  if (input.folder !== undefined) note.folder = normalizeFolder(input.folder)
  note.updated_at = isoNow()
  writeNote(note)
  return { ...note }
}

export const deleteNote = async (id: string): Promise<void> => {
  ensure()
  if (id.startsWith('task:')) {
    const task = data.tasks.find((item) => item.id === id.slice(5))
    if (!task) return
    task.note_md = null
    task.updated_at = isoNow()
    writeTask(task)
    return
  }
  removeFile(files.notes.get(id) ?? '')
  files.notes.delete(id)
  data.notes = data.notes.filter((note) => note.id !== id)
}

export const listCalendars = async (): Promise<CalendarSource[]> => {
  ensure()
  return data.calendars.map(toCalendar)
}

export const getCalendar = async (id: string): Promise<CalendarSource> => {
  ensure()
  const calendar = data.calendars.find((item) => item.id === id)
  if (!calendar) throw new Error('Календарь не найден')
  return toCalendar(calendar)
}

export const createCalendar = async (input: CreateCalendarInput): Promise<CalendarSource> => {
  ensure()
  const calendar: CalendarRecord = {
    id: randomUUID(),
    name: input.name.trim(),
    color: input.color ?? '#5B7CFF',
    kind: input.kind,
    ical_url: input.icalUrl ?? null,
    sync_enabled: true,
    last_synced_at: null,
    last_error: null,
    created_at: isoNow(),
  }
  data.calendars.push(calendar)
  writeCalendar(calendar)
  return toCalendar(calendar)
}

export const updateCalendar = async (input: UpdateCalendarInput): Promise<CalendarSource> => {
  ensure()
  const calendar = data.calendars.find((item) => item.id === input.id)
  if (!calendar) throw new Error('Календарь не найден')
  if (input.name !== undefined) calendar.name = input.name.trim()
  if (input.color !== undefined) calendar.color = input.color
  if (input.syncEnabled !== undefined) calendar.sync_enabled = input.syncEnabled
  if (input.icalUrl !== undefined) calendar.ical_url = input.icalUrl
  writeCalendar(calendar)
  return toCalendar(calendar)
}

export const removeCalendar = async (id: string): Promise<void> => {
  ensure()
  const days = new Set(
    data.events
      .filter((event) => event.calendar_id === id)
      .map((event) => localDayKey(event.starts_at)),
  )
  data.events = data.events.filter((event) => event.calendar_id !== id)
  rewriteEventDays(days)
  removeFile(files.calendars.get(id) ?? '')
  files.calendars.delete(id)
  data.calendars = data.calendars.filter((calendar) => calendar.id !== id)
}

export const markCalendarSynced = async (id: string): Promise<void> => {
  ensure()
  const calendar = data.calendars.find((item) => item.id === id)
  if (!calendar) return
  calendar.last_synced_at = isoNow()
  calendar.last_error = null
  writeCalendar(calendar)
}

export const markCalendarError = async (id: string, message: string): Promise<void> => {
  ensure()
  const calendar = data.calendars.find((item) => item.id === id)
  if (!calendar) return
  calendar.last_error = message.slice(0, 500)
  writeCalendar(calendar)
}

export const listEvents = async (from: string, to: string): Promise<CalendarEvent[]> => {
  ensure()
  const start = new Date(from).getTime()
  const end = new Date(to).getTime()
  return data.events
    .filter((event) => new Date(event.starts_at).getTime() < end && new Date(event.ends_at).getTime() > start)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.ends_at.localeCompare(b.ends_at))
    .map(toEvent)
}

export const listUpcomingEvents = async (from: string, limit: number): Promise<CalendarEvent[]> => {
  ensure()
  const start = new Date(from).getTime()
  return data.events
    .filter((event) => new Date(event.ends_at).getTime() > start)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.ends_at.localeCompare(b.ends_at))
    .slice(0, limit)
    .map(toEvent)
}

export const getEvent = async (id: string): Promise<CalendarEvent> => {
  ensure()
  const event = data.events.find((item) => item.id === id)
  if (!event) throw new Error('Событие не найдено')
  return toEvent(event)
}

export const createEvent = async (input: CreateEventInput): Promise<CalendarEvent> => {
  ensure()
  const now = isoNow()
  const event: EventRecord = {
    id: randomUUID(),
    calendar_id: input.calendarId,
    uid: null,
    title: input.title,
    description: input.description ?? null,
    location: input.location ?? null,
    starts_at: isoDate(input.startsAt, now),
    ends_at: isoDate(input.endsAt, now),
    all_day: input.allDay ?? false,
    color: input.color ?? null,
    status: 'confirmed',
    task_id: null,
    synced_at: null,
    created_at: now,
    updated_at: now,
  }
  data.events.push(event)
  writeEventDay(localDayKey(event.starts_at))
  return toEvent(event)
}

export const updateEvent = async (input: UpdateEventInput): Promise<CalendarEvent> => {
  ensure()
  const event = data.events.find((item) => item.id === input.id)
  if (!event) throw new Error('Событие не найдено')
  const previousDay = localDayKey(event.starts_at)
  if (input.title !== undefined) event.title = input.title
  if (input.description !== undefined) event.description = input.description
  if (input.location !== undefined) event.location = input.location
  if (input.startsAt !== undefined) event.starts_at = isoDate(input.startsAt)
  if (input.endsAt !== undefined) event.ends_at = isoDate(input.endsAt)
  if (input.allDay !== undefined) event.all_day = input.allDay
  if (input.color !== undefined) event.color = input.color
  event.updated_at = isoNow()
  rewriteEventDays([previousDay, localDayKey(event.starts_at)])
  return toEvent(event)
}

export const deleteEvent = async (id: string): Promise<void> => {
  ensure()
  const event = data.events.find((item) => item.id === id)
  if (!event) return
  data.events = data.events.filter((item) => item.id !== id)
  writeEventDay(localDayKey(event.starts_at))
}

export const linkEventTask = async (id: string, taskId: string | null): Promise<CalendarEvent> => {
  ensure()
  const event = data.events.find((item) => item.id === id)
  if (!event) throw new Error('Событие не найдено')
  event.task_id = taskId
  event.updated_at = isoNow()
  writeEventDay(localDayKey(event.starts_at))
  return toEvent(event)
}

export interface IcalItem {
  uid: string
  title: string
  description: string | null
  location: string | null
  startsAt: string
  endsAt: string
  allDay: boolean
}

export const replaceIcalEvents = async (
  calendarId: string,
  items: IcalItem[],
): Promise<{ imported: number; removed: number }> => {
  ensure()
  const stamp = isoNow()
  const affected = new Set<string>()
  const existing = data.events.filter((event) => event.calendar_id === calendarId)
  for (const event of existing) affected.add(localDayKey(event.starts_at))
  const byUid = new Map(existing.filter((event) => event.uid).map((event) => [event.uid as string, event]))
  const seen = new Set<string>()
  let imported = 0
  for (const item of items) {
    seen.add(item.uid)
    const current = byUid.get(item.uid)
    if (current) {
      current.title = item.title
      current.description = item.description
      current.location = item.location
      current.starts_at = isoDate(item.startsAt)
      current.ends_at = isoDate(item.endsAt)
      current.all_day = item.allDay
      current.synced_at = stamp
      current.updated_at = stamp
      affected.add(localDayKey(current.starts_at))
    } else {
      const event: EventRecord = {
        id: randomUUID(),
        calendar_id: calendarId,
        uid: item.uid,
        title: item.title,
        description: item.description,
        location: item.location,
        starts_at: isoDate(item.startsAt),
        ends_at: isoDate(item.endsAt),
        all_day: item.allDay,
        color: null,
        status: 'confirmed',
        task_id: null,
        synced_at: stamp,
        created_at: stamp,
        updated_at: stamp,
      }
      data.events.push(event)
      affected.add(localDayKey(event.starts_at))
    }
    imported += 1
  }
  const removed = data.events.filter(
    (event) => event.calendar_id === calendarId && !seen.has(event.uid ?? ''),
  )
  for (const event of removed) affected.add(localDayKey(event.starts_at))
  data.events = data.events.filter(
    (event) => event.calendar_id !== calendarId || seen.has(event.uid ?? ''),
  )
  rewriteEventDays(affected)
  return { imported, removed: removed.length }
}

export const countIcalCalendars = async (): Promise<number> => {
  ensure()
  return data.calendars.filter((calendar) => calendar.kind === 'ical').length
}

export const listIcalCalendars = async (): Promise<CalendarSource[]> => {
  ensure()
  return data.calendars
    .filter((calendar) => calendar.kind === 'ical' && calendar.sync_enabled)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(toCalendar)
}
