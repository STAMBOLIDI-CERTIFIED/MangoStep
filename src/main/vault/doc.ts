import fs from 'node:fs'
import path from 'node:path'
import YAML from 'yaml'

export interface ParsedDoc {
  data: Record<string, unknown>
  body: string
}

const translit: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g',
}

export const slugify = (value: string, fallback = 'item'): string => {
  const text = [...value.toLowerCase()]
    .map((char) => translit[char] ?? char)
    .join('')
  const slug = text
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56)
  return slug || fallback
}

export const fileNameFor = (title: string, id: string, fallback = 'item'): string =>
  `${slugify(title, fallback)}-${id.slice(0, 8)}.md`

export const splitDoc = (content: string): ParsedDoc => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content)
  if (!match) return { data: {}, body: content }
  let data: Record<string, unknown> = {}
  try {
    const parsed = YAML.parse(match[1])
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>
    }
  } catch {
    data = {}
  }
  return { data, body: content.slice(match[0].length) }
}

export const readDoc = (file: string): ParsedDoc | null => {
  try {
    return splitDoc(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

export const writeDoc = (file: string, data: Record<string, unknown>, body = ''): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const yaml = YAML.stringify(data, { lineWidth: 0 }).trimEnd()
  const content = `---\n${yaml}\n---\n${body ? `\n${body.replace(/\s+$/, '')}\n` : ''}`
  const temp = `${file}.tmp-${process.pid}`
  fs.writeFileSync(temp, content, 'utf8')
  fs.renameSync(temp, file)
}

export const removeFile = (file: string): void => {
  try {
    fs.rmSync(file, { force: true })
  } catch {
    // Ignore cleanup errors for missing files.
  }
}

export const listMarkdown = (dir: string): string[] => {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && !entry.name.startsWith('.'))
      .map((entry) => path.join(dir, entry.name))
  } catch {
    return []
  }
}

export const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback

export const asNullableString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null

export const asNumber = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

export const asNullableNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

export const asBoolean = (value: unknown, fallback = false): boolean =>
  typeof value === 'boolean' ? value : fallback

export const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

export const asRecordArray = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
      )
    : []

export const isoNow = (): string => new Date().toISOString()

const normalizeTimestamp = (value: string): string => {
  const match =
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(?:([+-])(\d{2})(?::?(\d{2}))?)?$/.exec(
      value.trim(),
    )
  if (!match) return value
  const fraction = (match[3] ?? '0').padEnd(3, '0').slice(0, 3)
  const offset = match[4] ? `${match[4]}${match[5]}:${match[6] ?? '00'}` : ''
  return `${match[1]}T${match[2]}.${fraction}${offset}`
}

export const isoDate = (value: unknown, fallback = isoNow()): string => {
  if (typeof value === 'string' && value.length > 0) {
    const normalized = normalizeTimestamp(value)
    const date = new Date(normalized)
    if (!Number.isNaN(date.getTime())) return date.toISOString()
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString()
  return fallback
}

export const localDayKey = (value: string | Date): string => {
  const date = value instanceof Date ? value : new Date(value)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
