import { useState } from 'react'
import {
  CalendarDays,
  ChevronDown,
  Database,
  FileBarChart,
  FolderKanban,
  LayoutDashboard,
  Library,
  ListTodo,
  NotebookPen,
  PanelLeftClose,
  Repeat2,
  PanelLeftOpen,
  Settings,
} from 'lucide-react'
import mangoMark from '@/assets/mango-mark.png'
import { useAppStore, type Page } from '@/stores/useAppStore'
import { SectionIcon } from '@/components/section-icons'
import { ElapsedClock } from '@/components/ElapsedClock'
import { cn } from '@/lib/utils'

interface NavItem {
  page: Page
  label: string
  icon: typeof LayoutDashboard
}

const mainItems: NavItem[] = [
  { page: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { page: 'tasks', label: 'Задачи', icon: ListTodo },
  { page: 'habits', label: 'Привычки', icon: Repeat2 },
  { page: 'projects', label: 'Проекты', icon: FolderKanban },
  { page: 'calendar', label: 'Календарь', icon: CalendarDays },
  { page: 'notes', label: 'Заметки', icon: NotebookPen },
]

export const Sidebar = (): React.JSX.Element => {
  const page = useAppStore((state) => state.page)
  const setPage = useAppStore((state) => state.setPage)
  const reportsTab = useAppStore((state) => state.reportsTab)
  const setReportsTab = useAppStore((state) => state.setReportsTab)
  const timer = useAppStore((state) => state.timer)
  const sections = useAppStore((state) => state.sections)
  const activeSectionId = useAppStore((state) => state.activeSectionId)
  const focusSection = useAppStore((state) => state.focusSection)
  const info = useAppStore((state) => state.info)
  const collapsed = useAppStore((state) => state.sidebarCollapsed)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)
  const [reportsOpen, setReportsOpen] = useState(true)
  const vaultName = info?.vaultPath?.split('/').filter(Boolean).pop() ?? 'Markdown'

  const itemClass = (active: boolean): string =>
    cn(
      'group relative flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors duration-150 before:absolute before:left-0 before:top-1/2 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-[#F5A524] before:transition-opacity before:content-[""]',
      active
        ? 'bg-white/[0.09] font-medium text-foreground before:opacity-100'
        : 'text-white/55 before:opacity-0 hover:bg-white/[0.06] hover:text-foreground',
    )

  const openReports = (tab: 'analytics' | 'entries'): void => {
    setReportsTab(tab)
    setPage('reports')
  }

  return (
    <aside
      className={cn(
        'sidebar-shell relative flex shrink-0 flex-col border-r border-white/[0.08] transition-[width] duration-200',
        collapsed ? 'w-[64px]' : 'w-[240px]',
      )}
    >
      <div className={cn('flex items-center gap-2.5 pb-4 pt-4', collapsed ? 'justify-center px-2' : 'px-4')}>
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] p-1">
          <img src={mangoMark} alt="" className="size-full object-contain" />
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-semibold leading-tight tracking-tight">
              MangoStep
            </div>
            <div className="text-[10px] text-muted-foreground">Рабочее пространство</div>
          </div>
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
          title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
            collapsed && 'hidden',
          )}
        >
          <PanelLeftClose className="size-3.5" />
        </button>
      </div>
      <div className="mx-4 border-t border-dashed border-white/10" />

      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        {collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Развернуть меню"
            title="Развернуть меню"
            className="mb-2 flex h-8 w-full items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        )}
        <div className={cn('px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70', collapsed && 'sr-only')}>
          Основное
        </div>
        <nav className="flex flex-col gap-0.5">
          {mainItems.slice(0, 5).map((item) => {
            const Icon = item.icon
            const active = page === item.page
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => setPage(item.page)}
                className={itemClass(active)}
                title={item.label}
              >
                <Icon
                  className={cn(
                    'size-4 shrink-0 transition-colors',
                    active ? 'text-white' : 'text-white/40 group-hover:text-white/80',
                  )}
                />
                <span className={cn('flex-1 text-left', collapsed && 'sr-only')}>{item.label}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => {
              if (page === 'reports') {
                setReportsOpen((value) => !value)
                return
              }
              setReportsOpen(true)
              openReports(reportsTab)
            }}
            className={itemClass(page === 'reports')}
            title="Отчёты"
          >
            <FileBarChart
              className={cn(
                'size-4 shrink-0 transition-colors',
                page === 'reports' ? 'text-white' : 'text-white/40 group-hover:text-white/80',
              )}
            />
            <span className={cn('flex-1 text-left', collapsed && 'sr-only')}>Отчёты</span>
            {!collapsed && (
              <ChevronDown
                className={cn(
                  'size-3.5 transition-transform',
                  page === 'reports' ? 'text-white/60' : 'text-muted-foreground',
                  !reportsOpen && '-rotate-90',
                )}
              />
            )}
          </button>
          {reportsOpen && !collapsed && (
            <div className="relative ml-4 border-l border-border/70 py-0.5 pl-3">
              {[
                { id: 'analytics' as const, label: 'Сводка' },
                { id: 'entries' as const, label: 'Записи' },
              ].map((item) => {
                const active = page === 'reports' && reportsTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openReports(item.id)}
                    className={cn(
                      'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[12px] transition-colors',
                      active
                        ? 'font-medium text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full border transition-all',
                        active
                          ? 'border-white/70 bg-white/70'
                          : 'border-white/15 bg-transparent',
                      )}
                    />
                    {item.label}
                  </button>
                )
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setPage('sections')}
            className={itemClass(page === 'sections')}
            title="Разделы"
          >
            <Library
              className={cn(
                'size-4 shrink-0 transition-colors',
                page === 'sections' ? 'text-white' : 'text-white/40 group-hover:text-white/80',
              )}
            />
            <span className={cn('flex-1 text-left', collapsed && 'sr-only')}>Разделы</span>
          </button>

          {sections.length > 0 && !collapsed && (
            <div className="relative ml-4 border-l border-border/70 py-0.5 pl-3">
              {sections.slice(0, 5).map((section) => {
                const active = page === 'sections' && activeSectionId === section.id
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => focusSection(section.id)}
                    aria-current={active ? 'page' : undefined}
                    title={section.name}
                    className={cn(
                      'group/section flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[12px] transition-colors',
                      active
                        ? 'bg-white/[0.07] font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-white/[0.04] hover:text-foreground',
                    )}
                  >
                    <span
                      className="flex size-4 shrink-0 items-center justify-center"
                      style={{ color: section.color }}
                    >
                      <SectionIcon name={section.icon} className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{section.name}</span>
                    <span className="tabular text-[10px] text-muted-foreground/60">
                      {section.item_count}
                    </span>
                  </button>
                )
              })}
              {sections.length > 5 && (
                <button
                  type="button"
                  onClick={() => setPage('sections')}
                  className="flex h-7 w-full items-center px-2 text-[10px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  Все разделы
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setPage('notes')}
            className={itemClass(page === 'notes')}
            title="Заметки"
          >
            <NotebookPen
              className={cn(
                'size-4 shrink-0 transition-colors',
                page === 'notes' ? 'text-white' : 'text-white/40 group-hover:text-white/80',
              )}
            />
            <span className={cn('flex-1 text-left', collapsed && 'sr-only')}>Заметки</span>
          </button>
        </nav>

        <div className={cn('px-2 pb-1.5 pt-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70', collapsed && 'sr-only')}>
          Система
        </div>
        <nav className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => setPage('settings')}
            className={itemClass(page === 'settings')}
            title="Настройки"
          >
            <Settings
              className={cn(
                'size-4 shrink-0 transition-colors',
                page === 'settings' ? 'text-white' : 'text-white/40 group-hover:text-white/80',
              )}
            />
            <span className={cn('flex-1 text-left', collapsed && 'sr-only')}>Настройки</span>
          </button>
        </nav>
      </div>

      <div className={cn('space-y-2 p-3', collapsed && 'hidden')}>
        {timer?.task_id && (
          <button
            type="button"
            onClick={() => setPage('overview')}
            className="w-full rounded-lg border border-white/[0.08] bg-card px-3 py-2.5 text-left transition-colors hover:border-white/15"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  timer.segment_started_at ? 'bg-success' : 'bg-warning',
                )}
              />
              {timer.segment_started_at ? 'Идёт учёт' : 'Пауза'}
              <ElapsedClock
                timer={timer}
                className="ml-auto tabular text-[12px] font-semibold normal-case text-foreground"
              />
            </div>
            <div className="mt-1 truncate text-[11px] text-muted-foreground">
              {timer.task_title}
            </div>
          </button>
        )}

        <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-card p-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white text-[11px] font-semibold text-[#0b0d10]">
            MS
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-medium">Локальный профиль</div>
            <div className="flex items-center gap-1 truncate text-[10px] text-muted-foreground">
              <Database className="size-2.5" />
              <span className="truncate">Markdown · {vaultName}</span>
            </div>
          </div>
          <span
            className={cn(
              'size-2 shrink-0 rounded-full',
              info?.fallbackReason ? 'bg-warning' : 'bg-success',
            )}
            title="Markdown-хранилище"
          />
        </div>
        <div className="px-1 text-[10px] text-muted-foreground/55">MangoStep v{info?.version}</div>
      </div>
    </aside>
  )
}
