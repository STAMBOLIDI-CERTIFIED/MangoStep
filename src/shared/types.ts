export type TaskStatus = 'backlog' | 'in_progress' | 'done'
export type ThemeName = 'light' | 'dark'
export type DbMode = 'embedded' | 'external' | 'markdown'

export interface Project {
  id: string
  name: string
  color: string
  archived_at: string | null
  created_at: string
  task_count: number
}

export interface Tag {
  id: string
  name: string
}

export interface Task {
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
  tracked_seconds: number
  created_at: string
  updated_at: string
  completed_at: string | null
  project_name: string | null
  project_color: string | null
  tags: Tag[]
}

export interface TimerState {
  task_id: string | null
  project_id: string | null
  description: string
  session_started_at: string | null
  segment_started_at: string | null
  accumulated_seconds: number
  task_title: string | null
  project_name: string | null
  project_color: string | null
}

export interface TimerStateView extends TimerState {
  elapsed_seconds: number
  is_running: boolean
  is_paused: boolean
}

export type PomodoroPhase = 'idle' | 'work' | 'short_break' | 'long_break'

export interface PomodoroConfig {
  workMinutes: number
  breakMinutes: number
  longBreakMinutes: number
  cyclesBeforeLongBreak: number
}

export interface PomodoroStateView {
  active: boolean
  phase: PomodoroPhase
  cycle: number
  config: PomodoroConfig
  task_id: string | null
  task_title: string | null
  started_at: string | null
  phase_started_at: string | null
  phase_ends_at: string | null
  phase_duration_seconds: number
  remaining_seconds: number
}

export interface StartPomodoroInput {
  taskId: string
  config?: Partial<PomodoroConfig>
}

export interface TimeEntry {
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

export interface StatsSummary {
  today_seconds: number
  week_seconds: number
  month_seconds: number
  entries_count: number
  active_days: number
  average_entry_seconds: number
  best_day_seconds: number
}

export interface DailyPoint {
  day: string
  seconds: number
}

export interface ProjectBreakdown {
  project_id: string | null
  name: string
  color: string
  seconds: number
}

export interface AppInfo {
  version: string
  platform: string
  dbMode: DbMode
  dbHost: string
  dbPort: number
  database: string
  dataDir: string
  pgVersion: string
  fallbackReason: string | null
  vaultPath: string
}

export interface SettingsView {
  timezone: string
  weekStartsOn: 0 | 1
  dailyGoalMinutes: number
  theme: ThemeName
  dbMode: DbMode
  external: {
    host: string
    port: number
    user: string
    database: string
    ssl: boolean
  } | null
}

export interface GitHubBackupConfigView {
  repository: string
  branch: string
  path: string
  hasToken: boolean
  autoBackupEnabled: boolean
  autoBackupIntervalMinutes: number
  lastBackupAt: string | null
  lastCommitSha: string | null
  lastCommitUrl: string | null
  lastBackupFiles: number | null
  lastBackupBytes: number | null
  lastAutoBackupAt: string | null
  lastAutoBackupCheckAt: string | null
  lastAutoBackupError: string | null
  lastRestoreAt: string | null
  lastRestoreFiles: number | null
  lastRestoreCommitSha: string | null
  lastRestorePointPath: string | null
}

export interface SaveGitHubBackupConfigInput {
  repository: string
  branch?: string
  path?: string
  token?: string
  clearToken?: boolean
  autoBackupEnabled?: boolean
  autoBackupIntervalMinutes?: number
}

export interface GitHubBackupResult {
  commitSha: string
  commitUrl: string
  branch: string
  path: string
  files: number
  bytes: number
  createdAt: string
}

export interface GitHubRestoreResult {
  commitSha: string
  commitUrl: string
  branch: string
  path: string
  files: number
  bytes: number
  createdAt: string
  restorePointPath: string
}

export interface GitHubAccessInfo {
  login: string
  repository: string
  private: boolean
  defaultBranch: string
}

export type SectionFieldType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'date'
  | 'select'
  | 'url'
  | 'checkbox'

export type SectionValue = string | number | boolean | null

export interface SectionField {
  id: string
  label: string
  type: SectionFieldType
  options: string[]
  required: boolean
}

export interface Section {
  id: string
  name: string
  description: string
  icon: string
  color: string
  status_label: string
  status_options: string[]
  status_colors: Record<string, string>
  fields: SectionField[]
  item_count: number
  created_at: string
  updated_at: string
}

export interface SectionFieldInput {
  id?: string
  label: string
  type: SectionFieldType
  options?: string[]
  required?: boolean
}

export interface UploadCoverDataInput {
  name: string
  data: Uint8Array
}

export interface CreateSectionInput {
  name: string
  description?: string
  icon?: string
  color?: string
  statusLabel?: string
  statusOptions?: string[]
  statusColors?: Record<string, string>
  fields?: SectionFieldInput[]
}

export interface UpdateSectionInput {
  id: string
  name?: string
  description?: string
  icon?: string
  color?: string
  statusLabel?: string
  statusOptions?: string[]
  statusColors?: Record<string, string>
  fields?: SectionFieldInput[]
}

export interface SectionItem {
  id: string
  section_id: string
  title: string
  cover_url: string | null
  status: string | null
  rating: number | null
  verdict_md: string
  tags: string[]
  favorite: boolean
  values: Record<string, SectionValue>
  created_at: string
  updated_at: string
}

export interface CreateSectionItemInput {
  sectionId: string
  title: string
  coverUrl?: string | null
  status?: string | null
  rating?: number | null
  verdictMd?: string
  tags?: string[]
  favorite?: boolean
  values?: Record<string, SectionValue>
}

export interface UpdateSectionItemInput {
  id: string
  title?: string
  coverUrl?: string | null
  status?: string | null
  rating?: number | null
  verdictMd?: string
  tags?: string[]
  favorite?: boolean
  values?: Record<string, SectionValue>
}

export interface Note {
  id: string
  title: string
  body_md: string
  pinned: boolean
  folder: string
  created_at: string
  updated_at: string
}

export interface CreateNoteInput {
  title?: string
  bodyMd?: string
  folder?: string
}

export interface UpdateNoteInput {
  id: string
  title?: string
  bodyMd?: string
  pinned?: boolean
  folder?: string
}

export interface TaskFilter {
  status?: TaskStatus | 'all'
  projectId?: string | null
}



export interface Skill {
  id: string
  name: string
  level: number
  target: number
  color: string
  created_at: string
  updated_at: string
}

export interface CreateSkillInput {
  name: string
  level?: number
  target?: number
  color?: string
}

export interface UpdateSkillInput {
  id: string
  name?: string
  level?: number
  target?: number
  color?: string
}

export interface Habit {
  id: string
  name: string
  color: string
  target_per_week: number
  skillId?: string
  completed_days: string[]
  created_at: string
  updated_at: string
}

export interface CreateHabitInput {
  name: string
  color?: string
  targetPerWeek?: number
  skillId?: string | null
}

export interface UpdateHabitInput {
  id: string
  name?: string
  color?: string
  targetPerWeek?: number
  skillId?: string | null
}

export interface CreateProjectInput {
  name: string
  color?: string
}

export interface CreateTaskInput {
  title: string
  projectId?: string | null
  estimateMinutes?: number | null
  priority?: number
  notes?: string | null
  noteMd?: string | null
  dueAt?: string | null
  tagIds?: string[]
}

export interface UpdateTaskInput {
  id: string
  title?: string
  projectId?: string | null
  estimateMinutes?: number | null
  priority?: number
  notes?: string | null
  noteMd?: string | null
  dueAt?: string | null
  status?: TaskStatus
  tagIds?: string[]
}

export interface StartTimerInput {
  taskId: string
  description?: string
}

export interface EntryRange {
  from: string
  to: string
}

export interface CreateEntryInput {
  taskId?: string | null
  projectId?: string | null
  description?: string
  startedAt: string
  endedAt: string
  billable?: boolean
}

export type CalendarKind = 'local' | 'ical'

export interface CalendarSource {
  id: string
  name: string
  color: string
  kind: CalendarKind
  ical_url: string | null
  sync_enabled: boolean
  last_synced_at: string | null
  last_error: string | null
  event_count: number
  created_at: string
}

export interface CalendarEvent {
  id: string
  calendar_id: string
  calendar_name: string
  calendar_color: string
  calendar_kind: CalendarKind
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
  created_at: string
  updated_at: string
}

export interface CreateCalendarInput {
  name: string
  color?: string
  kind: CalendarKind
  icalUrl?: string | null
}

export interface UpdateCalendarInput {
  id: string
  name?: string
  color?: string
  syncEnabled?: boolean
  icalUrl?: string | null
}

export interface CreateEventInput {
  calendarId: string
  title: string
  description?: string | null
  location?: string | null
  startsAt: string
  endsAt: string
  allDay?: boolean
  color?: string | null
}

export interface UpdateEventInput {
  id: string
  title?: string
  description?: string | null
  location?: string | null
  startsAt?: string
  endsAt?: string
  allDay?: boolean
  color?: string | null
}

export interface CalendarSyncResult {
  imported: number
  removed: number
}

export interface ExternalConfigInput {
  host: string
  port: number
  user: string
  password: string
  database: string
  ssl?: boolean
}

export interface TimetrackApi {
  app: {
    getInfo(): Promise<AppInfo>
    openDataDir(): Promise<void>
    chooseVault(): Promise<string | null>
    openExternal(url: string): Promise<void>
    minimize(): Promise<void>
    maximize(): Promise<void>
    close(): Promise<void>
  }
  github: {
    getConfig(): Promise<GitHubBackupConfigView>
    saveConfig(input: SaveGitHubBackupConfigInput): Promise<GitHubBackupConfigView>
    test(): Promise<GitHubAccessInfo>
    backup(): Promise<GitHubBackupResult>
    restore(): Promise<GitHubRestoreResult>
    openRepo(): Promise<void>
  }
  projects: {
    list(): Promise<Project[]>
    create(input: CreateProjectInput): Promise<Project>
    remove(id: string): Promise<void>
  }
  tags: {
    list(): Promise<Tag[]>
    create(name: string): Promise<Tag>
  }
  habits: {
    list(): Promise<Habit[]>
    create(input: CreateHabitInput): Promise<Habit>
    update(input: UpdateHabitInput): Promise<Habit>
    remove(id: string): Promise<void>
    toggleDay(id: string, day: string): Promise<Habit>
  }
  skills: {
    list(): Promise<Skill[]>
    create(input: CreateSkillInput): Promise<Skill>
    update(input: UpdateSkillInput): Promise<Skill>
    remove(id: string): Promise<void>
  }
  tasks: {
    list(filter?: TaskFilter): Promise<Task[]>
    create(input: CreateTaskInput): Promise<Task>
    update(input: UpdateTaskInput): Promise<Task>
    remove(id: string): Promise<void>
    toggleDone(id: string): Promise<Task>
  }
  timer: {
    get(): Promise<TimerStateView>
    start(input: StartTimerInput): Promise<TimerStateView>
    pause(): Promise<TimerStateView>
    resume(): Promise<TimerStateView>
    stop(): Promise<TimeEntry | null>
    toggle(): Promise<TimerStateView | TimeEntry | null>
    onUpdate(cb: (state: TimerStateView) => void): () => void
  }
  entries: {
    list(range: EntryRange): Promise<TimeEntry[]>
    create(input: CreateEntryInput): Promise<TimeEntry>
    remove(id: string): Promise<void>
    export(range: EntryRange): Promise<string | null>
  }
  notes: {
    list(): Promise<Note[]>
    folders(): Promise<string[]>
    createFolder(name: string): Promise<string>
    renameFolder(folder: string, name: string): Promise<string>
    removeFolder(folder: string, recursive?: boolean): Promise<void>
    create(input: CreateNoteInput): Promise<Note>
    update(input: UpdateNoteInput): Promise<Note>
    remove(id: string): Promise<void>
  }
  sections: {
    list(): Promise<Section[]>
    create(input: CreateSectionInput): Promise<Section>
    update(input: UpdateSectionInput): Promise<Section>
    remove(id: string): Promise<void>
    items(sectionId: string): Promise<SectionItem[]>
    createItem(input: CreateSectionItemInput): Promise<SectionItem>
    updateItem(input: UpdateSectionItemInput): Promise<SectionItem>
    removeItem(id: string): Promise<void>
    uploadCover(): Promise<{ url: string; path: string } | null>
    uploadCoverData(input: UploadCoverDataInput): Promise<{ url: string; path: string } | null>
  }
  reports: {
    exportPdf(range: EntryRange): Promise<string | null>
  }
  pomodoro: {
    get(): Promise<PomodoroStateView>
    start(input: StartPomodoroInput): Promise<PomodoroStateView>
    stop(): Promise<PomodoroStateView>
    skip(): Promise<PomodoroStateView>
    onUpdate(cb: (state: PomodoroStateView) => void): () => void
  }
  stats: {
    summary(): Promise<StatsSummary>
    daily(days: number): Promise<DailyPoint[]>
    byProject(days: number): Promise<ProjectBreakdown[]>
    streak(): Promise<number>
  }
  calendars: {
    list(): Promise<CalendarSource[]>
    create(input: CreateCalendarInput): Promise<CalendarSource>
    update(input: UpdateCalendarInput): Promise<CalendarSource>
    remove(id: string): Promise<void>
    sync(id: string): Promise<CalendarSyncResult>
    syncAll(): Promise<CalendarSyncResult>
  }
  events: {
    list(range: EntryRange): Promise<CalendarEvent[]>
    upcoming(limit?: number): Promise<CalendarEvent[]>
    create(input: CreateEventInput): Promise<CalendarEvent>
    update(input: UpdateEventInput): Promise<CalendarEvent>
    remove(id: string): Promise<void>
    linkTask(id: string, taskId: string | null): Promise<CalendarEvent>
  }
  settings: {
    get(): Promise<SettingsView>
    setTimezone(timezone: string): Promise<void>
    setDailyGoal(minutes: number): Promise<void>
    setTheme(theme: ThemeName): Promise<void>
    restart(): Promise<void>
  }
}
