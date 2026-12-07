import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CalendarClock,
  CalendarDays,
  Clock3,
  Command,
  FileBarChart,
  FolderKanban,
  LayoutDashboard,
  Library,
  ListTodo,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Repeat2,
  Search,
  Settings,
  Square,
} from 'lucide-react'
import type { Page } from '@/stores/useAppStore'
import { useAppStore } from '@/stores/useAppStore'
import { parseQuickTask } from '@/lib/nl'
import { cn, localDayKey } from '@/lib/utils'

interface Item {
  id: string
  label: string
  hint?: string
  icon: React.ReactNode
  run: () => void | Promise<void>
}

export const CommandPalette = (): React.JSX.Element => {
  const open = useAppStore((state) => state.commandOpen)
  const setOpen = useAppStore((state) => state.setCommandOpen)
  const setPage = useAppStore((state) => state.setPage)
  const setReportsTab = useAppStore((state) => state.setReportsTab)
  const tasks = useAppStore((state) => state.tasks)
  const notes = useAppStore((state) => state.notes)
  const sections = useAppStore((state) => state.sections)
  const requestSectionQuickAdd = useAppStore((state) => state.requestSectionQuickAdd)
  const projects = useAppStore((state) => state.projects)
  const upcoming = useAppStore((state) => state.upcoming)
  const createTask = useAppStore((state) => state.createTask)
  const createNote = useAppStore((state) => state.createNote)
  const setNoteFocusId = useAppStore((state) => state.setNoteFocusId)
  const setNotice = useAppStore((state) => state.setNotice)
  const timer = useAppStore((state) => state.timer)
  const startTimer = useAppStore((state) => state.startTimer)
  const pauseTimer = useAppStore((state) => state.pauseTimer)
  const resumeTimer = useAppStore((state) => state.resumeTimer)
  const stopTimer = useAppStore((state) => state.stopTimer)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(!open)
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setOpen])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setIndex(0)
    const timerId = setTimeout(() => inputRef.current?.focus(), 40)
    return () => clearTimeout(timerId)
  }, [open])

  const go = (page: Page) => (): void => {
    setPage(page)
    setOpen(false)
  }

  const items = useMemo<Item[]>(() => {
    const pages: Item[] = [
      {
        id: 'page:overview',
        label: 'Обзор',
        hint: 'Перейти',
        icon: <LayoutDashboard />,
        run: go('overview'),
      },
      {
        id: 'page:entries',
        label: 'Записи времени',
        hint: 'Отчёты',
        icon: <Clock3 />,
        run: () => {
          setReportsTab('entries')
          setPage('reports')
          setOpen(false)
        },
      },
      { id: 'page:tasks', label: 'Задачи', hint: 'Перейти', icon: <ListTodo />, run: go('tasks') },
      {
        id: 'page:habits',
        label: 'Привычки',
        hint: 'Перейти',
        icon: <Repeat2 />,
        run: go('habits'),
      },
      {
        id: 'page:projects',
        label: 'Проекты',
        hint: 'Перейти',
        icon: <FolderKanban />,
        run: go('projects'),
      },
      {
        id: 'page:calendar',
        label: 'Календарь',
        hint: 'Перейти',
        icon: <CalendarDays />,
        run: go('calendar'),
      },
      {
        id: 'page:reports',
        label: 'Отчёты',
        hint: 'Перейти',
        icon: <FileBarChart />,
        run: () => {
          setReportsTab('analytics')
          setPage('reports')
          setOpen(false)
        },
      },
      {
        id: 'page:notes',
        label: 'Заметки',
        hint: 'Перейти',
        icon: <NotebookPen />,
        run: go('notes'),
      },
      {
        id: 'page:sections',
        label: 'Разделы',
        hint: 'Перейти',
        icon: <Library />,
        run: go('sections'),
      },
      {
        id: 'page:settings',
        label: 'Настройки',
        hint: 'Перейти',
        icon: <Settings />,
        run: go('settings'),
      },
    ]

    const openDailyNote = async (): Promise<void> => {
      const title = `Дневник ${localDayKey(new Date())}`
      const existing = notes.find((note) => note.title.trim().toLowerCase() === title.toLowerCase())
      const note =
        existing ??
        (await createNote({
          title,
          bodyMd: '# Дневник\n\n## Фокус дня\n\n- [ ] Первая задача\n\n## Заметки\n\n\n## Итоги\n\n',
        }))
      if (!note) return
      setOpen(false)
      setNoteFocusId(note.id)
      setPage('notes')
    }

    const quickCreate: Item[] = []
    const value = query.trim()
    if (value) {
      quickCreate.push(
        {
          id: 'create:task',
          label: `Создать задачу «${value}»`,
          hint: 'Быстрый ввод',
          icon: <Plus />,
          run: async () => {
            const parsed = parseQuickTask(value, projects)
            const task = await createTask({
              title: parsed.title || value,
              projectId: parsed.projectId,
              priority: parsed.priority ?? 3,
              estimateMinutes: parsed.estimateMinutes,
            })
            if (!task) return
            setOpen(false)
            setPage('tasks')
            setNotice(`Задача создана: ${task.title}`)
          },
        },
        {
          id: 'create:note',
          label: `Создать заметку «${value}»`,
          hint: 'Быстрый ввод',
          icon: <NotebookPen />,
          run: async () => {
            const note = await createNote({ title: value, bodyMd: '' })
            if (!note) return
            setOpen(false)
            setNoteFocusId(note.id)
            setPage('notes')
          },
        },
      )
    }

    const controls: Item[] = [
      {
        id: 'daily-note',
        label: 'Дневник на сегодня',
        hint: localDayKey(new Date()),
        icon: <NotebookPen />,
        run: openDailyNote,
      },
    ]
    if (timer?.task_id) {
      controls.push(
        timer.segment_started_at
          ? {
              id: 'timer:pause',
              label: 'Пауза таймера',
              hint: timer.task_title ?? undefined,
              icon: <Pause />,
              run: () => {
                setOpen(false)
                void pauseTimer()
              },
            }
          : {
              id: 'timer:resume',
              label: 'Продолжить таймер',
              hint: timer.task_title ?? undefined,
              icon: <Play />,
              run: () => {
                setOpen(false)
                void resumeTimer()
              },
            },
        {
          id: 'timer:stop',
          label: 'Остановить таймер',
          hint: timer.task_title ?? undefined,
          icon: <Square />,
          run: () => {
            setOpen(false)
            void stopTimer()
          },
        },
      )
    }

    const taskItems: Item[] = tasks
      .filter((task) => task.status !== 'done')
      .slice(0, 30)
      .map((task) => ({
        id: `task:${task.id}`,
        label: task.title,
        hint: task.project_name ?? 'Запустить таймер',
        icon: <Play />,
        run: async () => {
          setOpen(false)
          setPage('overview')
          await startTimer(task.id)
        },
      }))

    const noteItems: Item[] = notes.slice(0, 40).map((note) => ({
      id: `note:${note.id}`,
      label: note.title || 'Без названия',
      hint: note.folder || 'Заметка',
      icon: <NotebookPen />,
      run: () => {
        setOpen(false)
        setNoteFocusId(note.id)
        setPage('notes')
      },
    }))

    const projectItems: Item[] = projects.map((project) => ({
      id: `project:${project.id}`,
      label: project.name,
      hint: 'Проект',
      icon: <FolderKanban />,
      run: go('projects'),
    }))

    const sectionQuickItems: Item[] = sections.map((section) => ({
      id: `section:quick:${section.id}`,
      label: `Новая запись: ${section.name}`,
      hint: 'Разделы',
      icon: <Library />,
      run: () => {
        setOpen(false)
        requestSectionQuickAdd(section.id)
      },
    }))

    const eventItems: Item[] = upcoming.slice(0, 12).map((event) => ({
      id: `event:${event.id}`,
      label: event.title,
      hint: event.calendar_name,
      icon: <CalendarClock />,
      run: go('calendar'),
    }))

    return [
      ...quickCreate,
      ...pages,
      ...controls,
      ...taskItems,
      ...noteItems,
      ...projectItems,
      ...sectionQuickItems,
      ...eventItems,
    ]
  }, [
    tasks,
    notes,
    projects,
    sections,
    upcoming,
    query,
    timer,
    setOpen,
    setPage,
    requestSectionQuickAdd,
    setReportsTab,
    setNoteFocusId,
    setNotice,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
    createTask,
    createNote,
  ])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter((item) =>
      `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(needle),
    )
  }, [items, query])

  useEffect(() => {
    if (index >= filtered.length) setIndex(Math.max(0, filtered.length - 1))
  }, [filtered.length, index])

  const runItem = (item: Item | undefined): void => {
    if (!item) return
    void item.run()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-start justify-center bg-black/55 px-4 pt-[16vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onMouseDown={() => setOpen(false)}
        >
          <motion.div
            className="w-full max-w-xl overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-border/70 px-4">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setIndex(0)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault()
                    setIndex((current) => Math.min(filtered.length - 1, current + 1))
                  }
                  if (event.key === 'ArrowUp') {
                    event.preventDefault()
                    setIndex((current) => Math.max(0, current - 1))
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    runItem(filtered[index])
                  }
                }}
                placeholder="Найти задачу, заметку, проект или команду…"
                className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                esc
              </kbd>
            </div>

            <div className="max-h-[52vh] overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                  Ничего не найдено
                </div>
              ) : (
                filtered.map((item, itemIndex) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setIndex(itemIndex)}
                    onClick={() => runItem(item)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                      itemIndex === index
                        ? 'bg-primary/12 text-foreground'
                        : 'text-muted-foreground hover:bg-[rgb(var(--tint-rgb)_/_0.05)]',
                    )}
                  >
                    <span
                      className={cn(
                        '[&>svg]:size-3.5',
                        itemIndex === index ? 'text-primary' : 'text-muted-foreground',
                      )}
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.hint && (
                      <span className="max-w-[45%] truncate text-[11px] text-muted-foreground">
                        {item.hint}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border/70 px-4 py-2 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <Command className="size-3" />K — открыть
              </span>
              <span>↑ ↓ выбрать · Enter выполнить</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
