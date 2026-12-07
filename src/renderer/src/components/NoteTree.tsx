import { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react'
import type { Note } from '@shared/types'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface FolderNode {
  path: string
  name: string
  children: FolderNode[]
  notes: Note[]
}

const formatWhen = (iso: string): string => {
  const date = new Date(iso)
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  return sameDay
    ? date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}

const buildTree = (folders: string[], notes: Note[]): FolderNode[] => {
  const roots: FolderNode[] = []
  const known = new Map<string, FolderNode>()
  const ensure = (path: string): FolderNode => {
    const existing = known.get(path)
    if (existing) return existing
    const parts = path.split('/')
    const name = parts.pop() ?? path
    const parentPath = parts.join('/')
    const node: FolderNode = { path, name, children: [], notes: [] }
    known.set(path, node)
    if (parentPath) ensure(parentPath).children.push(node)
    else roots.push(node)
    return node
  }

  for (const folder of folders) {
    if (folder) ensure(folder)
  }
  for (const note of notes) {
    if (note.folder) ensure(note.folder).notes.push(note)
  }

  const sort = (nodes: FolderNode[]): void => {
    nodes.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    for (const node of nodes) {
      node.notes.sort((a, b) => a.title.localeCompare(b.title, 'ru'))
      sort(node.children)
    }
  }
  sort(roots)
  return roots
}

const pruneEmpty = (nodes: FolderNode[]): FolderNode[] =>
  nodes
    .map((node) => ({ ...node, children: pruneEmpty(node.children) }))
    .filter((node) => node.notes.length > 0 || node.children.length > 0)

export const NoteTree = ({
  notes,
  folders,
  selectedId,
  activeFolder,
  filtering,
  onSelectNote,
  onSelectFolder,
  onMoveNote,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}: {
  notes: Note[]
  folders: string[]
  selectedId: string | null
  activeFolder: string | null
  filtering: boolean
  onSelectNote: (id: string) => void
  onSelectFolder: (folder: string | null) => void
  onMoveNote: (noteId: string, folder: string) => void
  onCreateFolder: (path: string) => Promise<string | null>
  onRenameFolder: (folder: string, name: string) => Promise<string | null>
  onDeleteFolder: (folder: string) => void
}): React.JSX.Element => {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [creatingParent, setCreatingParent] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [dragOver, setDragOver] = useState<string | null>(null)

  const tree = useMemo(() => {
    const built = buildTree(folders, notes)
    return filtering ? pruneEmpty(built) : built
  }, [folders, notes, filtering])

  const rootNotes = useMemo(
    () => notes.filter((note) => !note.folder).sort((a, b) => a.title.localeCompare(b.title, 'ru')),
    [notes],
  )

  useEffect(() => {
    if (!selectedId) return
    const note = notes.find((item) => item.id === selectedId)
    if (!note?.folder) return
    const parts = note.folder.split('/')
    const ancestors = parts.map((_, index) => parts.slice(0, index + 1).join('/'))
    setCollapsed((current) => {
      const next = new Set(current)
      for (const ancestor of ancestors) next.delete(ancestor)
      return next
    })
  }, [selectedId, notes])

  const toggleCollapse = (path: string): void => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const startCreate = (parent: string): void => {
    setRenaming(null)
    setCreatingParent(parent)
    setNewName('')
    if (parent) {
      setCollapsed((current) => {
        const next = new Set(current)
        next.delete(parent)
        return next
      })
    }
  }

  const cancelCreate = (): void => {
    setCreatingParent(null)
    setNewName('')
  }

  const submitCreate = async (): Promise<void> => {
    if (creatingParent === null) return
    const name = newName.trim()
    if (!name) return
    const path = creatingParent ? `${creatingParent}/${name}` : name
    const created = await onCreateFolder(path)
    if (!created) return
    cancelCreate()
    onSelectFolder(created)
  }

  const startRename = (node: FolderNode): void => {
    setCreatingParent(null)
    setRenaming(node.path)
    setRenameValue(node.name)
  }

  const cancelRename = (): void => {
    setRenaming(null)
    setRenameValue('')
  }

  const submitRename = async (node: FolderNode): Promise<void> => {
    const name = renameValue.trim()
    if (!name || name === node.name) {
      cancelRename()
      return
    }
    const renamed = await onRenameFolder(node.path, name)
    if (!renamed) return
    cancelRename()
    if (activeFolder === node.path) onSelectFolder(renamed)
    else if (activeFolder?.startsWith(`${node.path}/`)) {
      onSelectFolder(`${renamed}${activeFolder.slice(node.path.length)}`)
    }
  }

  const handleDrop = (event: React.DragEvent, folder: string): void => {
    event.preventDefault()
    setDragOver(null)
    const noteId = event.dataTransfer.getData('text/note-id')
    if (noteId) onMoveNote(noteId, folder)
  }

  const createInput = (depth: number): React.JSX.Element => (
    <div
      className="flex items-center gap-1 py-0.5"
      style={{ paddingLeft: 4 + depth * 13 + 20 }}
    >
      <Folder className="size-3 shrink-0 text-muted-foreground" />
      <Input
        autoFocus
        value={newName}
        onChange={(event) => setNewName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void submitCreate()
          }
          if (event.key === 'Escape') {
            event.preventDefault()
            cancelCreate()
          }
        }}
        placeholder="Новая папка"
        className="h-6 min-w-0 flex-1 px-1 text-[11px]"
      />
    </div>
  )

  const renderNote = (note: Note, depth: number): React.JSX.Element => (
    <button
      key={note.id}
      type="button"
      draggable={!note.id.startsWith('task:')}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/note-id', note.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => onSelectNote(note.id)}
      className={cn(
        'group mb-0.5 flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left transition-colors active:cursor-grabbing',
        note.id === selectedId ? 'bg-secondary' : 'hover:bg-secondary/60',
      )}
      style={{ paddingLeft: 4 + depth * 13 + 38 }}
    >
      {note.pinned ? (
        <Pin className="size-2.5 shrink-0 text-primary" />
      ) : (
        <span className="size-2.5 shrink-0" />
      )}
      <span className="min-w-0 flex-1 truncate text-[11px] font-medium">
        {note.title || 'Без названия'}
      </span>
      {note.id.startsWith('task:') && (
        <span className="shrink-0 rounded border border-border px-1 text-[8px] uppercase text-muted-foreground">
          задача
        </span>
      )}
      <span className="shrink-0 text-[9px] text-muted-foreground">
        {formatWhen(note.updated_at)}
      </span>
    </button>
  )

  const renderNode = (node: FolderNode, depth: number): React.JSX.Element => {
    const isCollapsed = collapsed.has(node.path)
    const hasChildren = node.children.length > 0 || node.notes.length > 0
    const active = activeFolder === node.path
    const isDropTarget = dragOver === node.path
    const isRenaming = renaming === node.path
    return (
      <div key={node.path}>
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragOver(node.path)
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setDragOver((current) => (current === node.path ? null : current))
            }
          }}
          onDrop={(event) => handleDrop(event, node.path)}
          className={cn(
            'group flex items-center rounded-md transition-colors',
            active ? 'bg-secondary' : 'hover:bg-secondary/60',
            isDropTarget && 'bg-primary/10 ring-1 ring-primary/40',
          )}
          style={{ paddingLeft: 4 + depth * 13 }}
        >
          {hasChildren ? (
            <button
              type="button"
              aria-label={isCollapsed ? 'Развернуть папку' : 'Свернуть папку'}
              onClick={() => toggleCollapse(node.path)}
              className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
            >
              {isCollapsed ? (
                <ChevronRight className="size-3" />
              ) : (
                <ChevronDown className="size-3" />
              )}
            </button>
          ) : (
            <span className="size-5 shrink-0" />
          )}

          {isRenaming ? (
            <>
              <Folder className="size-3 shrink-0 text-muted-foreground" />
              <Input
                autoFocus
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void submitRename(node)
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    cancelRename()
                  }
                }}
                className="mx-1 h-6 min-w-0 flex-1 px-1 text-[11px]"
              />
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSelectFolder(node.path)
                if (isCollapsed) toggleCollapse(node.path)
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-[11px]"
            >
              {isCollapsed ? (
                <Folder className="size-3 shrink-0 text-muted-foreground" />
              ) : (
                <FolderOpen
                  className={cn(
                    'size-3 shrink-0',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
              )}
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
            </button>
          )}

          {!isRenaming && (
            <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <button
                type="button"
                aria-label="Новая подпапка"
                title="Новая подпапка"
                onClick={() => startCreate(node.path)}
                className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Plus className="size-3" />
              </button>
              <button
                type="button"
                aria-label="Переименовать папку"
                title="Переименовать"
                onClick={() => startRename(node)}
                className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Pencil className="size-2.5" />
              </button>
              <button
                type="button"
                aria-label="Удалить папку"
                title="Удалить папку"
                onClick={() => onDeleteFolder(node.path)}
                className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-destructive"
              >
                <Trash2 className="size-2.5" />
              </button>
            </div>
          )}
        </div>

        {!isCollapsed && (
          <div>
            {node.children.map((child) => renderNode(child, depth + 1))}
            {node.notes.map((note) => renderNote(note, depth + 1))}
            {creatingParent === node.path && createInput(depth + 1)}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {tree.length === 0 && rootNotes.length === 0 ? (
          <div>
            <p className="px-3 py-8 text-center text-[11px] text-muted-foreground">
              Ничего не найдено
            </p>
            {creatingParent === '' && createInput(0)}
          </div>
        ) : (
          <>
            {tree.map((node) => renderNode(node, 0))}
            {rootNotes.map((note) => renderNote(note, 0))}
            {creatingParent === '' && createInput(0)}
          </>
        )}
      </div>
      <div className="border-t border-border p-2">
        <button
          type="button"
          onClick={() => startCreate('')}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-border py-1.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-secondary/50 hover:text-foreground"
        >
          <FolderPlus className="size-3.5" />
          Новая папка
        </button>
      </div>
    </div>
  )
}
