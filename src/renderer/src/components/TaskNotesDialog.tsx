import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bold,
  Check,
  Code2,
  Columns2,
  Eye,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Loader2,
  Minus,
  NotebookPen,
  Pencil,
  Quote,
  Strikethrough,
  Table2,
} from 'lucide-react'
import type { Task } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { cn, toggleMarkdownCheckbox } from '@/lib/utils'
import { MarkdownPreview } from '@/components/MarkdownPreview'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

type EditorMode = 'write' | 'split' | 'preview'
type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

const modes: { value: EditorMode; label: string; icon: typeof Pencil }[] = [
  { value: 'write', label: 'Редактор', icon: Pencil },
  { value: 'split', label: 'Разделённый вид', icon: Columns2 },
  { value: 'preview', label: 'Просмотр', icon: Eye },
]

const ToolButton = ({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-[rgb(var(--tint-rgb)_/_0.05)] hover:text-foreground"
  >
    {children}
  </button>
)

export const TaskNotesDialog = ({
  open,
  onOpenChange,
  task,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  task: Task | null
}): React.JSX.Element | null => {
  const updateTask = useAppStore((state) => state.updateTask)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState('')
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [mode, setMode] = useState<EditorMode>('split')
  const draftRef = useRef(draft)
  const savedRef = useRef(saved)
  const taskId = task?.id ?? null

  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    savedRef.current = saved
  }, [saved])

  useEffect(() => {
    if (!open) return
    const initial = task?.note_md ?? ''
    setDraft(initial)
    setSaved(initial)
    setStatus('idle')
    setMode('split')
  }, [open, task?.id])

  const save = useCallback(
    async (value: string): Promise<void> => {
      if (!taskId) return
      setStatus('saving')
      const result = await updateTask({ id: taskId, noteMd: value.trim() ? value : null })
      if (!result) {
        setStatus('error')
        return
      }
      setSaved(value)
      setStatus(draftRef.current === value ? 'saved' : 'dirty')
    },
    [taskId, updateTask],
  )

  useEffect(() => {
    if (!open || !taskId || draft === saved) return
    setStatus('dirty')
    const timer = setTimeout(() => {
      void save(draft)
    }, 700)
    return () => clearTimeout(timer)
  }, [draft, saved, open, taskId, save])

  const focusRange = (start: number, end: number): void => {
    requestAnimationFrame(() => {
      const editor = editorRef.current
      if (!editor) return
      editor.focus()
      editor.setSelectionRange(start, end)
    })
  }

  const insertText = (text: string): void => {
    const editor = editorRef.current
    if (!editor) return
    const start = editor.selectionStart
    const end = editor.selectionEnd
    const next = draft.slice(0, start) + text + draft.slice(end)
    setDraft(next)
    focusRange(start + text.length, start + text.length)
  }

  const wrapSelection = (before: string, after: string, placeholder: string): void => {
    const editor = editorRef.current
    if (!editor) return
    const start = editor.selectionStart
    const end = editor.selectionEnd
    const selected = draft.slice(start, end) || placeholder
    const next = draft.slice(0, start) + before + selected + after + draft.slice(end)
    setDraft(next)
    focusRange(start + before.length, start + before.length + selected.length)
  }

  const replaceLines = (transform: (lines: string[]) => string[]): void => {
    const editor = editorRef.current
    if (!editor) return
    const start = editor.selectionStart
    const end = editor.selectionEnd
    const lineStart = draft.lastIndexOf('\n', start - 1) + 1
    const lineEnd = draft.indexOf('\n', end)
    const blockEnd = lineEnd === -1 ? draft.length : lineEnd
    const lines = draft.slice(lineStart, blockEnd).split('\n')
    const nextLines = transform(lines)
    const next = draft.slice(0, lineStart) + nextLines.join('\n') + draft.slice(blockEnd)
    setDraft(next)
    focusRange(lineStart, lineStart + nextLines.join('\n').length)
  }

  const togglePrefix = (prefix: string): void => {
    replaceLines((lines) => {
      const all = lines.every((line) => line.startsWith(prefix))
      return lines.map((line) => (all ? line.slice(prefix.length) : prefix + line))
    })
  }

  const toggleNumberedList = (): void => {
    replaceLines((lines) => {
      const all = lines.every((line) => /^\d+\.\s/.test(line))
      return all
        ? lines.map((line) => line.replace(/^\d+\.\s/, ''))
        : lines.map((line, index) => `${index + 1}. ${line}`)
    })
  }

  const insertTable = (): void => {
    insertText('| Колонка 1 | Колонка 2 |\n| --- | --- |\n|  |  |\n')
  }

  const continueList = (): boolean => {
    const editor = editorRef.current
    if (!editor || editor.selectionStart !== editor.selectionEnd) return false
    const caret = editor.selectionStart
    const lineStart = draft.lastIndexOf('\n', caret - 1) + 1
    const line = draft.slice(lineStart, caret)
    const match = line.match(/^(\s*)([-*+]|\d+\.)\s+(\[[ xX]\]\s+)?/)
    if (!match) return false

    const [full, indent, marker, checkbox] = match
    const content = line.slice(full.length)
    if (!content.trim()) {
      const next = draft.slice(0, lineStart) + draft.slice(caret)
      setDraft(next)
      focusRange(lineStart, lineStart)
      return true
    }

    const nextMarker = /^\d+\.$/.test(marker) ? `${Number.parseInt(marker, 10) + 1}.` : marker
    insertText(`\n${indent}${nextMarker} ${checkbox ?? ''}`)
    return true
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    const mod = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()

    if (mod && key === 's') {
      event.preventDefault()
      void save(draft)
      return
    }
    if (mod && key === 'enter') {
      event.preventDefault()
      void save(draft)
      handleOpenChange(false)
      return
    }
    if (mod && key === 'b') {
      event.preventDefault()
      wrapSelection('**', '**', 'жирный текст')
      return
    }
    if (mod && key === 'i') {
      event.preventDefault()
      wrapSelection('_', '_', 'курсив')
      return
    }
    if (mod && key === 'k') {
      event.preventDefault()
      wrapSelection('[', '](https://)', 'ссылка')
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      if (event.shiftKey) {
        const editor = editorRef.current
        if (!editor) return
        const start = editor.selectionStart
        const before = draft.slice(Math.max(0, start - 2), start)
        const remove = before.endsWith('  ') ? 2 : before.endsWith(' ') ? 1 : 0
        if (remove === 0) return
        const next = draft.slice(0, start - remove) + draft.slice(editor.selectionEnd)
        setDraft(next)
        focusRange(start - remove, start - remove)
      } else {
        insertText('  ')
      }
      return
    }
    if (event.key === 'Enter' && !event.shiftKey && !mod && continueList()) {
      event.preventDefault()
    }
  }

  const handleOpenChange = (next: boolean): void => {
    if (!next && draftRef.current !== savedRef.current) void save(draftRef.current)
    onOpenChange(next)
  }

  const words = useMemo(() => (draft.trim() ? draft.trim().split(/\s+/).length : 0), [draft])
  const readingMinutes = Math.max(1, Math.ceil(words / 180))

  if (!task) return null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex h-[84vh] w-[calc(100vw-3rem)] max-w-6xl flex-col gap-0 overflow-hidden p-0">
        <div className="flex items-start justify-between gap-4 border-b border-border/70 px-5 py-4 pr-12">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <NotebookPen className="size-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="truncate text-base">{task.title}</DialogTitle>
              <DialogDescription className="mt-0.5 flex items-center gap-2 truncate text-xs">
                {task.project_name ? (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: task.project_color ?? '#5B7CFF' }}
                    />
                    {task.project_name}
                  </span>
                ) : (
                  <span>Без проекта</span>
                )}
                <span className="opacity-40">·</span>
                <span>Markdown</span>
              </DialogDescription>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                'flex items-center gap-1.5 text-[11px]',
                status === 'error' ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {status === 'saving' ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
                  Сохраняем…
                </>
              ) : status === 'dirty' ? (
                <>
                  <span className="size-1.5 rounded-full bg-warning" />
                  Есть изменения
                </>
              ) : status === 'error' ? (
                'Ошибка сохранения'
              ) : (
                <>
                  <Check className="size-3 text-success" />
                  Сохранено
                </>
              )}
            </span>

            <div className="flex items-center rounded-lg border border-border/70 bg-surface/50 p-0.5">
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
                      'flex h-6 items-center gap-1 rounded-md px-2 text-[11px] transition-colors',
                      mode === item.value
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="size-3" />
                    <span className="hidden xl:inline">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-0.5 border-b border-border/70 bg-surface/30 px-3 py-1.5">
          <ToolButton label="Заголовок 1" onClick={() => togglePrefix('# ')}>
            <Heading1 className="size-3.5" />
          </ToolButton>
          <ToolButton label="Заголовок 2" onClick={() => togglePrefix('## ')}>
            <Heading2 className="size-3.5" />
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-border/70" />
          <ToolButton label="Жирный (⌘B)" onClick={() => wrapSelection('**', '**', 'жирный текст')}>
            <Bold className="size-3.5" />
          </ToolButton>
          <ToolButton label="Курсив (⌘I)" onClick={() => wrapSelection('_', '_', 'курсив')}>
            <Italic className="size-3.5" />
          </ToolButton>
          <ToolButton label="Зачёркнутый" onClick={() => wrapSelection('~~', '~~', 'текст')}>
            <Strikethrough className="size-3.5" />
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-border/70" />
          <ToolButton label="Маркированный список" onClick={() => togglePrefix('- ')}>
            <List className="size-3.5" />
          </ToolButton>
          <ToolButton label="Нумерованный список" onClick={toggleNumberedList}>
            <ListOrdered className="size-3.5" />
          </ToolButton>
          <ToolButton label="Чеклист" onClick={() => togglePrefix('- [ ] ')}>
            <ListChecks className="size-3.5" />
          </ToolButton>
          <ToolButton label="Цитата" onClick={() => togglePrefix('> ')}>
            <Quote className="size-3.5" />
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-border/70" />
          <ToolButton label="Код" onClick={() => wrapSelection('`', '`', 'код')}>
            <Code2 className="size-3.5" />
          </ToolButton>
          <ToolButton
            label="Блок кода"
            onClick={() => wrapSelection('\n```\n', '\n```\n', 'код')}
          >
            <Code2 className="size-3.5" />
          </ToolButton>
          <ToolButton label="Ссылка (⌘K)" onClick={() => wrapSelection('[', '](https://)', 'ссылка')}>
            <Link2 className="size-3.5" />
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-border/70" />
          <ToolButton label="Таблица" onClick={insertTable}>
            <Table2 className="size-3.5" />
          </ToolButton>
          <ToolButton label="Разделитель" onClick={() => insertText('\n---\n')}>
            <Minus className="size-3.5" />
          </ToolButton>
        </div>

        <div
          className={cn(
            'grid min-h-0 flex-1',
            mode === 'split' ? 'md:grid-cols-2' : 'grid-cols-1',
          )}
        >
          {mode !== 'preview' && (
            <div
              className={cn(
                'min-h-0 overflow-hidden bg-background/40',
                mode === 'split' && 'border-r border-border/70',
              )}
            >
              <textarea
                ref={editorRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder={
                  '# Заголовок\n\nПишите заметки в Markdown…\n\n- [ ] Первый пункт\n- [ ] Второй пункт'
                }
                spellCheck
                className="h-full min-h-0 w-full resize-none bg-transparent p-5 font-mono text-[13px] leading-6 text-foreground/90 outline-none placeholder:text-muted-foreground/40"
              />
            </div>
          )}

          {mode !== 'write' && (
            <div className="min-h-0 overflow-y-auto bg-surface/20 p-6">
              <MarkdownPreview
                content={draft}
                className="mx-auto max-w-3xl"
                onToggleCheck={(index) => setDraft((current) => toggleMarkdownCheckbox(current, index))}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-border/70 px-5 py-2.5 text-[11px] text-muted-foreground">
          <span className="hidden sm:inline">
            Markdown · GFM · автосохранение
          </span>
          <div className="flex items-center gap-3">
            <span>
              {words} слов{words > 0 ? ` · ~${readingMinutes} мин` : ''}
            </span>
            <span className="hidden sm:inline">{draft.length} символов</span>
            <Button size="sm" onClick={() => handleOpenChange(false)}>
              Готово
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
