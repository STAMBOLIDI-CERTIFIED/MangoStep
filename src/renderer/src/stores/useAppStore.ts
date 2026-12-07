import { create } from 'zustand'
import type {
  AppInfo,
  CalendarEvent,
  CalendarSource,
  CreateCalendarInput,
  CreateEntryInput,
  CreateEventInput,
  CreateHabitInput,
  CreateNoteInput,
  CreateProjectInput,
  CreateSectionInput,
  CreateSectionItemInput,
  CreateSkillInput,
  CreateTaskInput,
  DailyPoint,
  Habit,
  Note,
  PomodoroConfig,
  Skill,
  PomodoroStateView,
  Project,
  ProjectBreakdown,
  Section,
  SectionItem,
  SettingsView,
  StatsSummary,
  ThemeName,
  Tag,
  Task,
  TimeEntry,
  TimerStateView,
  UpdateCalendarInput,
  UpdateEventInput,
  UpdateHabitInput,
  UpdateNoteInput,
  UpdateSectionInput,
  UpdateSectionItemInput,
  UpdateSkillInput,
  UpdateTaskInput,
} from '@shared/types'
import { rangeForDays } from '@/lib/utils'
import { applyTheme } from '@/lib/theme'

export type ReportsTab = 'analytics' | 'entries'

export type Page =
  | 'overview'
  | 'time'
  | 'tasks'
  | 'projects'
  | 'calendar'
  | 'reports'
  | 'notes'
  | 'sections'
  | 'habits'
  | 'settings'

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

let errorTimer: ReturnType<typeof setTimeout> | null = null
let noticeTimer: ReturnType<typeof setTimeout> | null = null

interface AppStore {
  page: Page
  setPage: (page: Page) => void
  reportsTab: ReportsTab
  setReportsTab: (tab: ReportsTab) => void
  info: AppInfo | null
  projects: Project[]
  tags: Tag[]
  tasks: Task[]
  habits: Habit[]
  skills: Skill[]
  timer: TimerStateView | null
  pomodoro: PomodoroStateView | null
  commandOpen: boolean
  entries: TimeEntry[]
  summary: StatsSummary | null
  daily: DailyPoint[]
  byProject: ProjectBreakdown[]
  streak: number
  notes: Note[]
  noteFolders: string[]
  sections: Section[]
  sectionItems: SectionItem[]
  sectionItemsSectionId: string | null
  sectionQuickAddId: string | null
  activeSectionId: string | null
  noteFocusId: string | null
  sidebarCollapsed: boolean
  setNoteFocusId: (id: string | null) => void
  toggleSidebar: () => void
  upcoming: CalendarEvent[]
  settings: SettingsView | null
  historyDays: number
  calendars: CalendarSource[]
  calendarEvents: CalendarEvent[]
  calendarRange: { from: string; to: string } | null
  initializing: boolean
  error: string | null
  notice: string | null
  init: () => Promise<void>
  refreshAll: () => Promise<void>
  refreshProjects: () => Promise<void>
  refreshTags: () => Promise<void>
  refreshTasks: () => Promise<void>
  refreshHabits: () => Promise<void>
  refreshSkills: () => Promise<void>
  refreshTimer: () => Promise<void>
  refreshPomodoro: () => Promise<void>
  refreshEntries: () => Promise<void>
  refreshStats: () => Promise<void>
  refreshSettings: () => Promise<void>
  refreshCalendars: () => Promise<void>
  refreshUpcoming: () => Promise<void>
  refreshNotes: () => Promise<void>
  refreshNoteFolders: () => Promise<void>
  refreshSections: () => Promise<void>
  refreshSectionItems: (sectionId: string) => Promise<void>
  requestSectionQuickAdd: (sectionId: string) => void
  clearSectionQuickAdd: () => void
  setActiveSectionId: (sectionId: string | null) => void
  focusSection: (sectionId: string) => void
  createSection: (input: CreateSectionInput) => Promise<Section | null>
  updateSection: (input: UpdateSectionInput) => Promise<Section | null>
  removeSection: (id: string) => Promise<boolean>
  createSectionItem: (input: CreateSectionItemInput) => Promise<SectionItem | null>
  updateSectionItem: (input: UpdateSectionItemInput) => Promise<SectionItem | null>
  removeSectionItem: (id: string) => Promise<boolean>
  bulkUpdateSectionItems: (
    ids: string[],
    patch: { status?: string | null; favorite?: boolean },
  ) => Promise<boolean>
  bulkRemoveSectionItems: (ids: string[]) => Promise<boolean>
  createNoteFolder: (name: string) => Promise<string | null>
  renameNoteFolder: (folder: string, name: string) => Promise<string | null>
  removeNoteFolder: (folder: string, recursive?: boolean) => Promise<boolean>
  createNote: (input: CreateNoteInput) => Promise<Note | null>
  updateNote: (input: UpdateNoteInput) => Promise<Note | null>
  removeNote: (id: string) => Promise<void>
  loadCalendarEvents: (from: string, to: string) => Promise<void>
  syncCalendars: (id?: string) => Promise<void>
  createCalendar: (input: CreateCalendarInput) => Promise<CalendarSource | null>
  updateCalendar: (input: UpdateCalendarInput) => Promise<boolean>
  removeCalendar: (id: string) => Promise<boolean>
  createEvent: (input: CreateEventInput) => Promise<CalendarEvent | null>
  updateEvent: (input: UpdateEventInput) => Promise<boolean>
  removeEvent: (id: string) => Promise<boolean>
  linkEventTask: (id: string, taskId: string | null) => Promise<void>
  startEventTimer: (event: CalendarEvent) => Promise<void>
  setHistoryDays: (days: number) => Promise<void>
  setDailyGoal: (minutes: number) => Promise<void>
  setTheme: (theme: ThemeName) => Promise<void>
  startTimer: (taskId: string, description?: string) => Promise<void>
  pauseTimer: () => Promise<void>
  resumeTimer: () => Promise<void>
  stopTimer: () => Promise<void>
  startPomodoro: (taskId: string, config?: Partial<PomodoroConfig>) => Promise<boolean>
  stopPomodoro: () => Promise<void>
  skipPomodoro: () => Promise<void>
  setCommandOpen: (open: boolean) => void
  createTask: (input: CreateTaskInput) => Promise<Task | null>
  updateTask: (input: UpdateTaskInput) => Promise<Task | null>
  toggleTask: (id: string) => Promise<void>
  removeTask: (id: string) => Promise<void>
  createProject: (input: CreateProjectInput) => Promise<Project | null>
  removeProject: (id: string) => Promise<boolean>
  createTag: (name: string) => Promise<Tag | null>
  createHabit: (input: CreateHabitInput) => Promise<Habit | null>
  updateHabit: (input: UpdateHabitInput) => Promise<Habit | null>
  removeHabit: (id: string) => Promise<void>
  toggleHabitDay: (id: string, day: string) => Promise<void>
  createSkill: (input: CreateSkillInput) => Promise<Skill | null>
  updateSkill: (input: UpdateSkillInput) => Promise<Skill | null>
  removeSkill: (id: string) => Promise<void>
  addManualEntry: (input: CreateEntryInput) => Promise<boolean>
  removeEntry: (id: string) => Promise<void>
  restart: () => Promise<void>
  setError: (message: string) => void
  setNotice: (message: string) => void
}

export const useAppStore = create<AppStore>((set, get) => ({
  page: 'overview',
  setPage: (page) => set({ page }),
  reportsTab: 'analytics',
  setReportsTab: (reportsTab) => set({ reportsTab }),
  info: null,
  projects: [],
  tags: [],
  tasks: [],
  habits: [],
  skills: [],
  timer: null,
  pomodoro: null,
  commandOpen: false,
  entries: [],
  summary: null,
  daily: [],
  byProject: [],
  streak: 0,
  notes: [],
  noteFolders: [],
  sections: [],
  sectionItems: [],
  sectionItemsSectionId: null,
  sectionQuickAddId: null,
  activeSectionId: null,
  noteFocusId: null,
  sidebarCollapsed: false,
  upcoming: [],
  settings: null,
  historyDays: 7,
  calendars: [],
  calendarEvents: [],
  calendarRange: null,
  initializing: true,
  error: null,
  notice: null,

  init: async () => {
    try {
      const info = await window.timetrack.app.getInfo()
      set({ info })
      await Promise.all([
        get().refreshProjects(),
        get().refreshTags(),
        get().refreshTasks(),
        get().refreshHabits(),
        get().refreshSkills(),
        get().refreshTimer(),
        get().refreshPomodoro(),
        get().refreshEntries(),
        get().refreshStats(),
        get().refreshSettings(),
        get().refreshUpcoming(),
        get().refreshNotes(),
        get().refreshNoteFolders(),
        get().refreshSections(),
      ])
      window.timetrack.timer.onUpdate((timer) => {
        const previous = get().timer
        set({ timer })
        if (previous?.task_id && !timer.task_id) {
          void get().refreshEntries()
          void get().refreshStats()
          void get().refreshTasks()
          void get().refreshPomodoro()
        }
      })
      window.timetrack.pomodoro.onUpdate((state) => set({ pomodoro: state }))
    } catch (error) {
      get().setError(messageOf(error))
    } finally {
      set({ initializing: false })
    }
  },

  refreshAll: async () => {
    await Promise.all([
      get().refreshProjects(),
      get().refreshTags(),
      get().refreshTasks(),
      get().refreshHabits(),
      get().refreshSkills(),
      get().refreshTimer(),
      get().refreshPomodoro(),
      get().refreshEntries(),
      get().refreshStats(),
      get().refreshSettings(),
      get().refreshUpcoming(),
      get().refreshNotes(),
      get().refreshNoteFolders(),
      get().refreshSections(),
    ])
  },

  refreshProjects: async () => {
    try {
      set({ projects: await window.timetrack.projects.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshTags: async () => {
    try {
      set({ tags: await window.timetrack.tags.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshTasks: async () => {
    try {
      set({ tasks: await window.timetrack.tasks.list({ status: 'all' }) })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshHabits: async () => {
    try {
      set({ habits: await window.timetrack.habits.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshSkills: async () => {
    try {
      set({ skills: await window.timetrack.skills.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshTimer: async () => {
    try {
      set({ timer: await window.timetrack.timer.get() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshPomodoro: async () => {
    try {
      set({ pomodoro: await window.timetrack.pomodoro.get() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshEntries: async () => {
    try {
      set({ entries: await window.timetrack.entries.list(rangeForDays(get().historyDays)) })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshStats: async () => {
    try {
      const [summary, daily, byProject, streak] = await Promise.all([
        window.timetrack.stats.summary(),
        window.timetrack.stats.daily(14),
        window.timetrack.stats.byProject(30),
        window.timetrack.stats.streak(),
      ])
      set({ summary, daily, byProject, streak })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshSettings: async () => {
    try {
      const settings = await window.timetrack.settings.get()
      set({ settings })
      applyTheme(settings.theme)
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshCalendars: async () => {
    try {
      set({ calendars: await window.timetrack.calendars.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshUpcoming: async () => {
    try {
      set({ upcoming: await window.timetrack.events.upcoming(5) })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshNotes: async () => {
    try {
      set({ notes: await window.timetrack.notes.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshNoteFolders: async () => {
    try {
      set({ noteFolders: await window.timetrack.notes.folders() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  requestSectionQuickAdd: (sectionId) => set({ page: 'sections', sectionQuickAddId: sectionId }),
  clearSectionQuickAdd: () => set({ sectionQuickAddId: null }),
  setActiveSectionId: (sectionId) => set({ activeSectionId: sectionId }),
  focusSection: (sectionId) => set({ page: 'sections', activeSectionId: sectionId }),

  refreshSections: async () => {
    try {
      set({ sections: await window.timetrack.sections.list() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  refreshSectionItems: async (sectionId) => {
    try {
      set({
        sectionItems: await window.timetrack.sections.items(sectionId),
        sectionItemsSectionId: sectionId,
      })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  createSection: async (input) => {
    try {
      const section = await window.timetrack.sections.create(input)
      await get().refreshSections()
      set({ notice: 'Раздел создан' })
      return section
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateSection: async (input) => {
    try {
      const section = await window.timetrack.sections.update(input)
      await get().refreshSections()
      set({ notice: 'Раздел обновлён' })
      return section
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  removeSection: async (id) => {
    try {
      await window.timetrack.sections.remove(id)
      await get().refreshSections()
      if (get().sectionItemsSectionId === id) {
        set({ sectionItems: [], sectionItemsSectionId: null })
      }
      if (get().activeSectionId === id) set({ activeSectionId: null })
      set({ notice: 'Раздел удалён' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  createSectionItem: async (input) => {
    try {
      const item = await window.timetrack.sections.createItem(input)
      await Promise.all([get().refreshSectionItems(input.sectionId), get().refreshSections()])
      set({ notice: 'Запись добавлена' })
      return item
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateSectionItem: async (input) => {
    try {
      const item = await window.timetrack.sections.updateItem(input)
      await Promise.all([get().refreshSectionItems(item.section_id), get().refreshSections()])
      set({ notice: 'Запись обновлена' })
      return item
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  bulkUpdateSectionItems: async (ids, patch) => {
    try {
      await Promise.all(
        ids.map((id) => window.timetrack.sections.updateItem({ id, ...patch })),
      )
      const sectionId = get().sectionItemsSectionId
      if (sectionId) await get().refreshSectionItems(sectionId)
      await get().refreshSections()
      set({ notice: 'Записи обновлены' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  bulkRemoveSectionItems: async (ids) => {
    try {
      await Promise.all(ids.map((id) => window.timetrack.sections.removeItem(id)))
      const sectionId = get().sectionItemsSectionId
      if (sectionId) await get().refreshSectionItems(sectionId)
      await get().refreshSections()
      set({ notice: 'Записи удалены' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  removeSectionItem: async (id) => {
    try {
      const sectionId =
        get().sectionItems.find((item) => item.id === id)?.section_id ??
        get().sectionItemsSectionId
      await window.timetrack.sections.removeItem(id)
      if (sectionId) await get().refreshSectionItems(sectionId)
      await get().refreshSections()
      set({ notice: 'Запись удалена' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  createNoteFolder: async (name) => {
    try {
      const folder = await window.timetrack.notes.createFolder(name)
      await get().refreshNoteFolders()
      set({ notice: 'Папка создана' })
      return folder
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  renameNoteFolder: async (folder, name) => {
    try {
      const renamed = await window.timetrack.notes.renameFolder(folder, name)
      await Promise.all([get().refreshNotes(), get().refreshNoteFolders()])
      set({ notice: 'Папка переименована' })
      return renamed
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  removeNoteFolder: async (folder, recursive = false) => {
    try {
      await window.timetrack.notes.removeFolder(folder, recursive)
      await Promise.all([get().refreshNotes(), get().refreshNoteFolders()])
      set({ notice: 'Папка удалена' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  createNote: async (input) => {
    try {
      const note = await window.timetrack.notes.create(input)
      await get().refreshNotes()
      return note
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateNote: async (input) => {
    try {
      const note = await window.timetrack.notes.update(input)
      await Promise.all([
        get().refreshNotes(),
        input.id.startsWith('task:') ? get().refreshTasks() : Promise.resolve(),
      ])
      return note
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  removeNote: async (id) => {
    try {
      await window.timetrack.notes.remove(id)
      await Promise.all([
        get().refreshNotes(),
        id.startsWith('task:') ? get().refreshTasks() : Promise.resolve(),
      ])
      set({ notice: id.startsWith('task:') ? 'Заметка задачи очищена' : 'Заметка удалена' })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  loadCalendarEvents: async (from, to) => {
    try {
      set({
        calendarEvents: await window.timetrack.events.list({ from, to }),
        calendarRange: { from, to },
      })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  syncCalendars: async (id) => {
    try {
      const result = id
        ? await window.timetrack.calendars.sync(id)
        : await window.timetrack.calendars.syncAll()
      if (result.imported > 0 || result.removed > 0) {
        set({ notice: `Календарь обновлён: +${result.imported} / −${result.removed}` })
      }
      await get().refreshCalendars()
      const range = get().calendarRange
      if (range) await get().loadCalendarEvents(range.from, range.to)
      await get().refreshUpcoming()
    } catch (error) {
      get().setError(messageOf(error))
      await get().refreshCalendars()
    }
  },

  createCalendar: async (input) => {
    try {
      const calendar = await window.timetrack.calendars.create(input)
      await get().refreshCalendars()
      return calendar
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateCalendar: async (input) => {
    try {
      await window.timetrack.calendars.update(input)
      await get().refreshCalendars()
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  removeCalendar: async (id) => {
    try {
      await window.timetrack.calendars.remove(id)
      await get().refreshCalendars()
      const range = get().calendarRange
      if (range) await get().loadCalendarEvents(range.from, range.to)
      set({ notice: 'Календарь удалён' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  createEvent: async (input) => {
    try {
      const event = await window.timetrack.events.create(input)
      const range = get().calendarRange
      if (range) await get().loadCalendarEvents(range.from, range.to)
      await get().refreshCalendars()
      await get().refreshUpcoming()
      return event
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateEvent: async (input) => {
    try {
      await window.timetrack.events.update(input)
      const range = get().calendarRange
      if (range) await get().loadCalendarEvents(range.from, range.to)
      await get().refreshUpcoming()
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  removeEvent: async (id) => {
    try {
      await window.timetrack.events.remove(id)
      const range = get().calendarRange
      if (range) await get().loadCalendarEvents(range.from, range.to)
      await get().refreshCalendars()
      await get().refreshUpcoming()
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  linkEventTask: async (id, taskId) => {
    try {
      await window.timetrack.events.linkTask(id, taskId)
      const range = get().calendarRange
      if (range) await get().loadCalendarEvents(range.from, range.to)
      await get().refreshUpcoming()
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  startEventTimer: async (event) => {
    let taskId = event.task_id
    if (!taskId) {
      const task = await get().createTask({ title: event.title, priority: 3 })
      if (!task) return
      taskId = task.id
      await get().linkEventTask(event.id, task.id)
    }
    await get().startTimer(taskId)
    set({ page: 'overview' })
  },

  setHistoryDays: async (days) => {
    set({ historyDays: days })
    await get().refreshEntries()
  },

  setDailyGoal: async (minutes) => {
    try {
      await window.timetrack.settings.setDailyGoal(minutes)
      await get().refreshSettings()
      set({ notice: 'Дневная цель обновлена' })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  setTheme: async (theme) => {
    const previous = get().settings
    if (previous) set({ settings: { ...previous, theme } })
    applyTheme(theme)
    try {
      await window.timetrack.settings.setTheme(theme)
    } catch (error) {
      get().setError(messageOf(error))
      if (previous) {
        set({ settings: previous })
        applyTheme(previous.theme)
      }
    }
  },

  startTimer: async (taskId, description) => {
    try {
      set({ timer: await window.timetrack.timer.start({ taskId, description }) })
      await get().refreshTasks()
      await get().refreshPomodoro()
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  pauseTimer: async () => {
    try {
      set({ timer: await window.timetrack.timer.pause() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  resumeTimer: async () => {
    try {
      set({ timer: await window.timetrack.timer.resume() })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  stopTimer: async () => {
    try {
      await window.timetrack.timer.stop()
      await Promise.all([
        get().refreshTimer(),
        get().refreshPomodoro(),
        get().refreshEntries(),
        get().refreshStats(),
        get().refreshTasks(),
      ])
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  startPomodoro: async (taskId, config) => {
    try {
      const state = await window.timetrack.pomodoro.start({ taskId, config })
      set({ pomodoro: state })
      await Promise.all([get().refreshTimer(), get().refreshTasks()])
      set({ notice: 'Помодоро запущен' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  stopPomodoro: async () => {
    try {
      set({ pomodoro: await window.timetrack.pomodoro.stop() })
      set({ notice: 'Помодоро завершён' })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  skipPomodoro: async () => {
    try {
      set({ pomodoro: await window.timetrack.pomodoro.skip() })
      await Promise.all([get().refreshTimer(), get().refreshPomodoro()])
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  setCommandOpen: (open) => set({ commandOpen: open }),
  setNoteFocusId: (noteFocusId) => set({ noteFocusId }),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  createTask: async (input) => {
    try {
      const task = await window.timetrack.tasks.create(input)
      await Promise.all([get().refreshTasks(), get().refreshNotes()])
      return task
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateTask: async (input) => {
    try {
      const task = await window.timetrack.tasks.update(input)
      await Promise.all([get().refreshTasks(), get().refreshNotes()])
      return task
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  toggleTask: async (id) => {
    try {
      await window.timetrack.tasks.toggleDone(id)
      await Promise.all([get().refreshTasks(), get().refreshNotes()])
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  removeTask: async (id) => {
    try {
      await window.timetrack.tasks.remove(id)
      await Promise.all([get().refreshTasks(), get().refreshNotes()])
      set({ notice: 'Задача удалена' })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  createProject: async (input) => {
    try {
      const project = await window.timetrack.projects.create(input)
      await get().refreshProjects()
      return project
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  removeProject: async (id) => {
    try {
      await window.timetrack.projects.remove(id)
      await Promise.all([
        get().refreshProjects(),
        get().refreshTasks(),
        get().refreshEntries(),
        get().refreshStats(),
      ])
      set({ notice: 'Проект удалён' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  createTag: async (name) => {
    try {
      const tag = await window.timetrack.tags.create(name)
      await get().refreshTags()
      return tag
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  createHabit: async (input) => {
    try {
      const habit = await window.timetrack.habits.create(input)
      await get().refreshHabits()
      set({ notice: 'Привычка создана' })
      return habit
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateHabit: async (input) => {
    try {
      const habit = await window.timetrack.habits.update(input)
      await get().refreshHabits()
      return habit
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  removeHabit: async (id) => {
    try {
      await window.timetrack.habits.remove(id)
      await get().refreshHabits()
      set({ notice: 'Привычка удалена' })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  toggleHabitDay: async (id, day) => {
    try {
      await window.timetrack.habits.toggleDay(id, day)
      await get().refreshHabits()
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  createSkill: async (input) => {
    try {
      const skill = await window.timetrack.skills.create(input)
      await get().refreshSkills()
      set({ notice: 'Навык добавлен' })
      return skill
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  updateSkill: async (input) => {
    try {
      const skill = await window.timetrack.skills.update(input)
      await get().refreshSkills()
      return skill
    } catch (error) {
      get().setError(messageOf(error))
      return null
    }
  },

  removeSkill: async (id) => {
    try {
      await window.timetrack.skills.remove(id)
      await Promise.all([get().refreshSkills(), get().refreshHabits()])
      set({ notice: 'Навык удалён' })
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  addManualEntry: async (input) => {
    try {
      await window.timetrack.entries.create(input)
      await Promise.all([get().refreshEntries(), get().refreshStats(), get().refreshTasks()])
      set({ notice: 'Запись добавлена' })
      return true
    } catch (error) {
      get().setError(messageOf(error))
      return false
    }
  },

  removeEntry: async (id) => {
    try {
      await window.timetrack.entries.remove(id)
      await Promise.all([get().refreshEntries(), get().refreshStats()])
    } catch (error) {
      get().setError(messageOf(error))
    }
  },

  restart: async () => {
    await window.timetrack.settings.restart()
  },

  setError: (message) => {
    if (errorTimer) clearTimeout(errorTimer)
    set({ error: message })
    errorTimer = setTimeout(() => set({ error: null }), 5000)
  },

  setNotice: (message) => {
    if (noticeTimer) clearTimeout(noticeTimer)
    set({ notice: message })
    noticeTimer = setTimeout(() => set({ notice: null }), 4000)
  },
}))
