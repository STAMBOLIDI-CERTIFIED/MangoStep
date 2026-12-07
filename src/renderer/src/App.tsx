import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { useAppStore } from '@/stores/useAppStore'
import { TitleBar } from '@/components/TitleBar'
import { Sidebar } from '@/components/Sidebar'
import { Toast } from '@/components/Toast'
import { CommandPalette } from '@/components/CommandPalette'
import { OverviewPage } from '@/pages/OverviewPage'
import { TimePage } from '@/pages/TimePage'
import { TasksPage } from '@/pages/TasksPage'
import { ProjectsPage } from '@/pages/ProjectsPage'
import { CalendarPage } from '@/pages/CalendarPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { NotesPage } from '@/pages/NotesPage'
import { SectionsPage } from '@/pages/SectionsPage'
import { HabitsPage } from '@/pages/HabitsPage'
import { SettingsPage } from '@/pages/SettingsPage'

const pages = {
  overview: OverviewPage,
  time: TimePage,
  tasks: TasksPage,
  projects: ProjectsPage,
  calendar: CalendarPage,
  reports: ReportsPage,
  notes: NotesPage,
  sections: SectionsPage,
  habits: HabitsPage,
  settings: SettingsPage,
}

export default function App(): React.JSX.Element {
  const page = useAppStore((state) => state.page)
  const init = useAppStore((state) => state.init)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void init()
  }, [init])

  const Page = pages[page]

  return (
    <div className="app-shell flex h-full flex-col overflow-hidden bg-background">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1180px] px-6 py-6">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.12, ease: 'easeOut' }}
            >
              <Page />
            </motion.div>
          </div>
        </main>
      </div>
      <Toast />
      <CommandPalette />
    </div>
  )
}
