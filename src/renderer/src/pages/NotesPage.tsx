import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Columns2,
  Copy,
  Eye,
  FileText,
  Folder,
  Lightbulb,
  Link2,
  List,
  ListTodo,
  Network,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { MarkdownPreview } from '@/components/MarkdownPreview'
import { NoteGraph } from '@/components/NoteGraph'
import { NoteTree } from '@/components/NoteTree'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { buildNoteGraph } from '@/lib/noteGraph'
import { cn, localDayKey, toggleMarkdownCheckbox } from '@/lib/utils'

type Mode = 'write' | 'split' | 'preview'
type Filter = 'all' | 'tasks' | 'pinned'

const modes: { value: Mode; label: string; icon: typeof Pencil }[] = [
  { value: 'write', label: 'Редактор', icon: Pencil },
  { value: 'split', label: 'Два столбца', icon: Columns2 },
  { value: 'preview', label: 'Просмотр', icon: Eye },
]

const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'tasks', label: 'Задачи' },
  { value: 'pinned', label: 'Закреплённые' },
]

const templates = [
  {
    id: 'meeting',
    label: 'Встреча',
    icon: Users,
    body: '# Встреча\n\n**Дата:** \n\n## Участники\n\n- \n\n## Вопросы\n\n- \n\n## Решения\n\n- \n\n## Следующие шаги\n\n- [ ] ',
  },
  {
    id: 'idea',
    label: 'Идея',
    icon: Lightbulb,
    body: '# Идея\n\n## Суть\n\n\n## Зачем\n\n\n## Шаги\n\n- [ ] ',
  },
  {
    id: 'daily',
    label: 'Дневник',
    icon: BookOpen,
    body: '# Дневник\n\n## Что сделано\n\n- \n\n## Что мешало\n\n- \n\n## План\n\n- [ ] ',
  },
]

const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

export const NotesPage = (): React.JSX.Element => {
  const notes = useAppStore((state) => state.notes)
  const noteFolders = useAppStore((state) => state.noteFolders)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const createNote = useAppStore((state) => state.createNote)
  const updateNote = useAppStore((state) => state.updateNote)
  const removeNote = useAppStore((state) => state.removeNote)
  const createNoteFolder = useAppStore((state) => state.createNoteFolder)
  const renameNoteFolder = useAppStore((state) => state.renameNoteFolder)
  const removeNoteFolder = useAppStore((state) => state.removeNoteFolder)
  const setPage = useAppStore((state) => state.setPage)
  const setNotice = useAppStore((state) => state.setNotice)
  const noteFocusId = useAppStore((state) => state.noteFocusId)
  const setNoteFocusId = useAppStore((state) => state.setNoteFocusId)
  const setError = useAppStore((state) => state.setError)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [mode, setMode] = useState<Mode>('split')
  const [view, setView] = useState<'list' | 'graph'>('list')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [activeFolder, setActiveFolder] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [linksOpen, setLinksOpen] = useState(false)
  const baseline = useRef({ title: '', body: '' })
  const titleRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const selected = useMemo(
    () => notes.find((note) => note.id === selectedId) ?? null,
    [notes, selectedId],
  )
  const graph = useMemo(() => buildNoteGraph(notes), [notes])
  const backlinks = useMemo(() => {
    if (!selected) return []
    return graph.edges
      .filter((edge) => edge.target === selected.id)
      .map((edge) => notes.find((note) => note.id === edge.source))
      .filter((note): note is NonNullable<typeof note> => Boolean(note))
  }, [graph, notes, selected])
  const outgoing = useMemo(() => {
    if (!selected) return []
    return graph.edges
      .filter((edge) => edge.source === selected.id)
      .map((edge) => notes.find((note) => note.id === edge.target))
      .filter((note): note is NonNullable<typeof note> => Boolean(note))
  }, [graph, notes, selected])
  const isTaskNote = Boolean(selected?.id.startsWith('task:'))
  const linkedTask = isTaskNote
    ? tasks.find((task) => task.id === selected?.id.slice(5))
    : undefined
  const linkedProject = linkedTask?.project_id
    ? projects.find((project) => project.id === linkedTask.project_id)
    : undefined
  const words = body.trim() ? body.trim().split(/\s+/).length : 0
  const chars = body.length

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return notes.filter((note) => {
      if (filter === 'tasks' && !note.id.startsWith('task:')) return false
      if (filter === 'pinned' && !note.pinned) return false
      if (!q) return true
      return (
        note.title.toLowerCase().includes(q) || note.body_md.toLowerCase().includes(q)
      )
    })
  }, [notes, query, filter])

  const counts = useMemo(
    () => ({
      all: notes.length,
      tasks: notes.filter((note) => note.id.startsWith('task:')).length,
      pinned: notes.filter((note) => note.pinned).length,
    }),
    [notes],
  )

  useEffect(() => {
    if (!selectedId && notes.length > 0) setSelectedId(notes[0].id)
    if (selectedId && !notes.some((note) => note.id === selectedId)) {
      setSelectedId(notes[0]?.id ?? null)
    }
  }, [notes, selectedId])

  useEffect(() => {
    if (!noteFocusId) return
    if (!notes.some((note) => note.id === noteFocusId)) return
    setSelectedId(noteFocusId)
    setView('list')
    setNoteFocusId(null)
  }, [noteFocusId, notes, setNoteFocusId])

  useEffect(() => {
    if (!selected) return
    setTitle(selected.title)
    setBody(selected.body_md)
    baseline.current = { title: selected.title, body: selected.body_md }
  }, [selected?.id])

  useEffect(() => {
    if (!selected) return
    if (title === baseline.current.title && body === baseline.current.body) return
    const id = setTimeout(() => {
      void updateNote({ id: selected.id, title, bodyMd: body }).then((note) => {
        if (note) baseline.current = { title: note.title, body: note.body_md }
      })
    }, 700)
    return () => clearTimeout(id)
  }, [title, body, selected, updateNote])

  const selectNote = (id: string): void => {
    setSelectedId(id)
    const note = notes.find((item) => item.id === id)
    if (note) setActiveFolder(note.folder)
  }

  const openDailyNote = async (): Promise<void> => {
    const title = `Дневник ${localDayKey(new Date())}`
    const existing = notes.find(
      (note) => note.title.trim().toLowerCase() === title.toLowerCase(),
    )
    const note =
      existing ??
      (await createNote({
        title,
        bodyMd:
          '# Дневник\n\n## Фокус дня\n\n- [ ] Первая задача\n\n## Заметки\n\n\n## Итоги\n\n',
        folder: activeFolder ?? undefined,
      }))
    if (!note) return
    setSelectedId(note.id)
    setView('list')
    setMode('split')
  }

  const addNote = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    const note = await createNote({
      title: 'Новая заметка',
      bodyMd: '',
      folder: activeFolder ?? selected?.folder ?? undefined,
    })
    setBusy(false)
    if (note) {
      setSelectedId(note.id)
      setMode('split')
      requestAnimationFrame(() => {
        titleRef.current?.focus()
        titleRef.current?.select()
      })
    }
  }

  const remove = async (): Promise<void> => {
    if (!selected) return
    const question = isTaskNote
      ? `Очистить заметку задачи «${selected.title}»?`
      : `Удалить заметку «${selected.title}»?`
    if (!confirm(question)) return
    await removeNote(selected.id)
    setSelectedId(null)
  }

  const togglePin = async (): Promise<void> => {
    if (!selected) return
    const note = await updateNote({ id: selected.id, pinned: !selected.pinned })
    if (note) baseline.current = { title: note.title, body: note.body_md }
  }

  const insertTemplate = (value: string): void => {
    setBody(value)
    setMode('split')
    requestAnimationFrame(() => bodyRef.current?.focus())
  }

  const moveToFolder = async (noteId: string, folder: string): Promise<void> => {
    const note = notes.find((item) => item.id === noteId)
    if (!note || note.id.startsWith('task:') || note.folder === folder) return
    const patch =
      note.id === selectedId
        ? { id: note.id, folder, title, bodyMd: body }
        : { id: note.id, folder }
    const updated = await updateNote(patch)
    if (updated) {
      if (note.id === selectedId) setActiveFolder(folder)
      setNotice(folder ? 'Заметка перемещена в папку' : 'Заметка убрана из папки')
    }
  }

  const handleCreateFolder = async (path: string): Promise<string | null> => {
    const folder = await createNoteFolder(path)
    if (folder) setActiveFolder(folder)
    return folder
  }

  const handleRenameFolder = async (folder: string, name: string): Promise<string | null> =>
    renameNoteFolder(folder, name)

  const handleDeleteFolder = async (folder: string): Promise<void> => {
    const inside = notes.filter(
      (note) => note.folder === folder || note.folder.startsWith(`${folder}/`),
    ).length
    const question =
      inside > 0
        ? `Удалить папку «${folder}» и ${inside} заметок? Действие необратимо.`
        : `Удалить папку «${folder}»?`
    if (!confirm(question)) return
    const removed = await removeNoteFolder(folder, true)
    if (removed && (activeFolder === folder || activeFolder?.startsWith(`${folder}/`))) {
      setActiveFolder(null)
    }
  }

  const duplicate = async (): Promise<void> => {
    if (!selected) return
    const note = await createNote({
      title: `${selected.title} (копия)`,
      bodyMd: selected.body_md,
    })
    if (note) {
      setSelectedId(note.id)
      setNotice('Создана копия заметки')
    }
  }

  const toggleCheckbox = (index: number): void => {
    const next = toggleMarkdownCheckbox(body, index)
    if (next !== body) setBody(next)
  }

  const copyMarkdown = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(body)
      setNotice('Markdown скопирован')
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[640px] flex-col gap-4">
      <PageHeader
        title="Заметки"
        description="Заметки в Markdown с папками и графом связей. Связывайте их через [[Название]]."
        action={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-lg border border-border p-0.5">
              <button
                type="button"
                aria-label="Список заметок"
                title="Список заметок"
                onClick={() => setView('list')}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md transition-colors',
                  view === 'list'
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <List className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Граф связей"
                title="Граф связей"
                onClick={() => setView('graph')}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md transition-colors',
                  view === 'graph'
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Network className="size-3.5" />
              </button>
            </div>
            <Button variant="outline" onClick={() => void openDailyNote()} disabled={busy}>
              Дневник
            </Button>
            <Button onClick={() => void addNote()} disabled={busy}>
              <Plus />
              Новая заметка
            </Button>
          </div>
        }
      />

      {notes.length === 0 && noteFolders.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="size-8" />}
          title="Заметок пока нет"
          description="Создайте заметку для идей, решений и рабочих записей."
          action={
            <Button onClick={() => void addNote()} disabled={busy}>
              <Plus />
              Новая заметка
            </Button>
          }
        />
      ) : view === 'graph' ? (
        <div className="min-h-0 flex-1">
          <NoteGraph
            notes={notes}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onOpen={(id) => {
              selectNote(id)
              setView('list')
            }}
          />
        </div>
      ) : (
        <div
          className={cn(
            'grid min-h-0 flex-1 gap-3',
            linksOpen && selected
              ? 'lg:grid-cols-[280px_minmax(0,1fr)_230px]'
              : 'lg:grid-cols-[280px_minmax(0,1fr)]',
          )}
        >
          <aside className="flex min-h-0 flex-col rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="space-y-2 border-b border-border p-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Поиск заметок"
                  className="h-8 pl-8 text-[12px]"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {filters.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setFilter(item.value)}
                    className={cn(
                      'rounded-md px-2 py-1 text-[10px] transition-colors',
                      filter === item.value
                        ? 'bg-secondary font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/60',
                    )}
                  >
                    {item.label}
                    <span className="ml-1 text-muted-foreground">{counts[item.value]}</span>
                  </button>
                ))}
              </div>
            </div>
            <NoteTree
              notes={filtered}
              folders={noteFolders}
              selectedId={selectedId}
              activeFolder={activeFolder}
              filtering={query.trim().length > 0 || filter !== 'all'}
              onSelectNote={selectNote}
              onSelectFolder={setActiveFolder}
              onMoveNote={(noteId, folder) => void moveToFolder(noteId, folder)}
              onCreateFolder={handleCreateFolder}
              onRenameFolder={handleRenameFolder}
              onDeleteFolder={(folder) => void handleDeleteFolder(folder)}
            />
            <div className="border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground">
              {filtered.length} из {notes.length}
            </div>
          </aside>

          <section className="flex min-h-0 flex-col rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
                  <Input
                    ref={titleRef}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Заголовок"
                    className="h-8 min-w-0 flex-1 border-transparent bg-transparent px-1 text-[13px] font-medium shadow-none focus-visible:border-transparent"
                  />
                  <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
                    {modes.map((item) => {
                      const Icon = item.icon
                      return (
                        <button
                          key={item.value}
                          type="button"
                          title={item.label}
                          aria-label={item.label}
                          onClick={() => setMode(item.value)}
                          className={cn(
                            'flex size-6 items-center justify-center rounded transition-colors',
                            mode === item.value
                              ? 'bg-secondary text-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <Icon className="size-3.5" />
                        </button>
                      )
                    })}
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Связи заметки"
                    title="Связи заметки"
                    className={cn(linksOpen && 'bg-secondary text-foreground')}
                    onClick={() => setLinksOpen((value) => !value)}
                  >
                    <Link2 />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Дублировать заметку"
                    onClick={() => void duplicate()}
                  >
                    <Copy />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Скопировать Markdown"
                    onClick={() => void copyMarkdown()}
                  >
                    <FileText />
                  </Button>
                  {!isTaskNote && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={selected.pinned ? 'Открепить' : 'Закрепить'}
                      onClick={() => void togglePin()}
                    >
                      {selected.pinned ? <PinOff /> : <Pin />}
                    </Button>
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={isTaskNote ? 'Очистить заметку задачи' : 'Удалить заметку'}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => void remove()}
                  >
                    <Trash2 />
                  </Button>
                </div>

                {isTaskNote && linkedTask && (
                  <div className="flex items-center gap-2 border-b border-border bg-secondary/30 px-3 py-1.5 text-[11px] text-muted-foreground">
                    <ListTodo className="size-3.5 shrink-0" />
                    <span className="truncate">
                      Заметка задачи «{linkedTask.title}»
                      {linkedProject ? ` · ${linkedProject.name}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage('tasks')}
                      className="ml-auto shrink-0 text-primary hover:underline"
                    >
                      К задачам
                    </button>
                  </div>
                )}

                <div
                  className={cn(
                    'grid min-h-0 flex-1',
                    mode === 'split'
                      ? 'grid-cols-[minmax(0,3fr)_minmax(0,2fr)] divide-x divide-border'
                      : 'grid-cols-1',
                  )}
                >
                  {mode !== 'preview' && (
                    <textarea
                      ref={bodyRef}
                      value={body}
                      onChange={(event) => setBody(event.target.value)}
                      placeholder="Пишите в Markdown: # заголовок, - список, [[связь]]…"
                      className="h-full min-h-[420px] w-full resize-none bg-transparent p-4 font-mono text-[12px] leading-relaxed placeholder:text-muted-foreground/60 focus:outline-none"
                    />
                  )}
                  {mode !== 'write' && (
                    <div className="min-h-0 overflow-y-auto p-4">
                      {body.trim() ? (
                        <MarkdownPreview content={body} onToggleCheck={toggleCheckbox} />
                      ) : (
                        <div className="flex h-full min-h-[380px] flex-col items-center justify-center gap-4 text-center">
                          <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                            <NotebookPen className="size-5 text-muted-foreground" />
                          </div>
                          <div>
                            <div className="text-[13px] font-medium">Начните с шаблона</div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Или пишите слева — заметка сохранится автоматически.
                            </p>
                          </div>
                          <div className="grid w-full max-w-sm gap-2 sm:grid-cols-3">
                            {templates.map((template) => {
                              const Icon = template.icon
                              return (
                                <button
                                  key={template.id}
                                  type="button"
                                  onClick={() => insertTemplate(template.body)}
                                  className="flex flex-col items-center gap-1.5 rounded-lg border border-border/70 bg-background/40 px-2 py-3 text-[11px] transition-colors hover:bg-secondary/60"
                                >
                                  <Icon className="size-4 text-muted-foreground" />
                                  {template.label}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground">
                  <div className="flex min-w-0 items-center gap-2">
                    {!isTaskNote && (
                      <label className="flex items-center gap-1" title="Папка заметки">
                        <Folder className="size-3" />
                        <select
                          aria-label="Папка заметки"
                          value={selected.folder}
                          onChange={(event) => void moveToFolder(selected.id, event.target.value)}
                          className="max-w-[130px] cursor-pointer truncate bg-transparent text-[10px] text-muted-foreground outline-none"
                        >
                          <option value="">Корень</option>
                          {noteFolders.map((folder) => (
                            <option key={folder} value={folder}>
                              {folder}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <span className="truncate">
                      {isTaskNote ? 'Синхронизировано с задачей' : 'Автосохранение'} · обновлена{' '}
                      {formatDateTime(selected.updated_at)}
                    </span>
                  </div>
                  <span>
                    {words} слов · {chars} символов
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center text-[12px] text-muted-foreground">
                Выберите заметку слева
              </div>
            )}
          </section>

          {linksOpen && selected && (
            <aside className="flex min-h-0 flex-col rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <Link2 className="size-3.5 text-muted-foreground" />
                <span className="text-[11px] font-medium">Связи</span>
                <span className="ml-auto text-[10px] text-muted-foreground">
                  {backlinks.length + outgoing.length}
                </span>
                <button
                  type="button"
                  aria-label="Скрыть связи"
                  onClick={() => setLinksOpen(false)}
                  className="text-[11px] text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                <div className="px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Ссылаются сюда
                </div>
                <div className="mt-1 space-y-0.5">
                  {backlinks.length === 0 ? (
                    <p className="px-1 py-1 text-[11px] text-muted-foreground/70">Пока нет</p>
                  ) : (
                    backlinks.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => selectNote(note.id)}
                        className="block w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        {note.title}
                      </button>
                    ))
                  )}
                </div>
                <div className="mt-3 px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Ссылки отсюда
                </div>
                <div className="mt-1 space-y-0.5">
                  {outgoing.length === 0 ? (
                    <p className="px-1 py-1 text-[11px] text-muted-foreground/70">Пока нет</p>
                  ) : (
                    outgoing.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => selectNote(note.id)}
                        className="block w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        {note.title}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  )
}
