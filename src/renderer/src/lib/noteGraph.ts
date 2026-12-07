import type { Note } from '@shared/types'

export interface NoteGraphNode {
  id: string
  title: string
  folder: string
  pinned: boolean
  isTask: boolean
  degree: number
}

export interface NoteGraphEdge {
  source: string
  target: string
}

export interface NoteGraphData {
  nodes: NoteGraphNode[]
  edges: NoteGraphEdge[]
  unresolved: number
}

const linkPattern = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g

export const extractNoteLinks = (body: string): string[] => {
  const result: string[] = []
  linkPattern.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = linkPattern.exec(body)) !== null) {
    const value = match[1]?.trim()
    if (value) result.push(value)
  }
  return result
}

export const buildNoteGraph = (notes: Note[]): NoteGraphData => {
  const byId = new Map(notes.map((note) => [note.id.toLowerCase(), note]))
  const byTitle = new Map<string, Note>()
  const byBareTitle = new Map<string, Note>()

  for (const note of notes) {
    const key = note.title.trim().toLowerCase()
    if (!key) continue
    if (!byTitle.has(key)) byTitle.set(key, note)
    const bare = key.split('/').pop()?.trim() ?? ''
    if (bare && !byBareTitle.has(bare)) byBareTitle.set(bare, note)
  }

  const resolve = (raw: string): Note | null => {
    const key = raw.trim().toLowerCase()
    return byId.get(key) ?? byTitle.get(key) ?? byBareTitle.get(key.split('/').pop() ?? '') ?? null
  }

  const edges = new Map<string, NoteGraphEdge>()
  const degrees = new Map<string, number>()
  let unresolved = 0

  for (const note of notes) {
    for (const link of extractNoteLinks(note.body_md)) {
      const target = resolve(link)
      if (!target || target.id === note.id) {
        if (!target) unresolved += 1
        continue
      }
      const key = [note.id, target.id].sort().join('\u0000')
      if (edges.has(key)) continue
      edges.set(key, { source: note.id, target: target.id })
      degrees.set(note.id, (degrees.get(note.id) ?? 0) + 1)
      degrees.set(target.id, (degrees.get(target.id) ?? 0) + 1)
    }
  }

  return {
    nodes: notes.map((note) => ({
      id: note.id,
      title: note.title,
      folder: note.folder,
      pinned: note.pinned,
      isTask: note.id.startsWith('task:'),
      degree: degrees.get(note.id) ?? 0,
    })),
    edges: [...edges.values()],
    unresolved,
  }
}
