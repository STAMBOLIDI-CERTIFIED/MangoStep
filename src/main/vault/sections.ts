import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type {
  CreateSectionInput,
  CreateSectionItemInput,
  Section,
  SectionField,
  SectionFieldType,
  SectionItem,
  SectionValue,
  UpdateSectionInput,
  UpdateSectionItemInput,
} from '@shared/types'
import {
  asBoolean,
  asNullableNumber,
  asNullableString,
  asString,
  asStringArray,
  fileNameFor,
  isoNow,
  listMarkdown,
  readDoc,
  removeFile,
  slugify,
  writeDoc,
} from './doc'
import { vaultRoot } from './store'

interface SectionRecord {
  id: string
  name: string
  description: string
  icon: string
  color: string
  status_label: string
  status_options: string[]
  status_colors: Record<string, string>
  fields: SectionField[]
  created_at: string
  updated_at: string
}

interface SectionsFile {
  version: 1
  sections: SectionRecord[]
}

const FIELD_TYPES = new Set<SectionFieldType>([
  'text',
  'longtext',
  'number',
  'date',
  'select',
  'url',
  'checkbox',
])

const DEFAULT_STATUS_OPTIONS = ['Хочу', 'В процессе', 'Готово']
const STATUS_PALETTE = ['#5B7CFF', '#3DD68C', '#F5A524', '#F45B69', '#A78BFA', '#22D3EE', '#FB923C']
const DEFAULT_COLOR = '#5B7CFF'

const root = (): string => {
  const value = vaultRoot()
  if (!value) throw new Error('Хранилище не готово')
  return value
}

const sectionsFile = (): string => path.join(root(), '.mangostep', 'sections.json')
const sectionsRoot = (): string => path.join(root(), 'Sections')

const defaultBooks = (): SectionRecord => {
  const now = isoNow()
  return {
    id: randomUUID(),
    name: 'Книги',
    description: 'Прочитанные книги, оценки и короткие вердикты.',
    icon: 'book',
    color: '#F5A524',
    status_label: 'Статус',
    status_options: ['Хочу прочитать', 'Читаю', 'Прочитано', 'Брошено'],
    status_colors: {
      'Хочу прочитать': '#5B7CFF',
      Читаю: '#F5A524',
      Прочитано: '#3DD68C',
      Брошено: '#F45B69',
    },
    fields: [
      {
        id: 'author',
        label: 'Автор',
        type: 'text',
        options: [],
        required: false,
      },
      {
        id: 'finished_at',
        label: 'Дата прочтения',
        type: 'date',
        options: [],
        required: false,
      },
    ],
    created_at: now,
    updated_at: now,
  }
}

const normalizeField = (raw: unknown, index: number): SectionField | null => {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const label = asString(value.label).trim()
  if (!label) return null
  const type = FIELD_TYPES.has(value.type as SectionFieldType)
    ? (value.type as SectionFieldType)
    : 'text'
  const id = asString(value.id).trim() || `field_${slugify(label, 'field')}_${index}`
  return {
    id: id.slice(0, 64),
    label: label.slice(0, 80),
    type,
    options: asStringArray(value.options)
      .map((option) => option.trim())
      .filter(Boolean)
      .slice(0, 30),
    required: asBoolean(value.required),
  }
}

const normalizeFields = (raw: unknown): SectionField[] => {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const fields: SectionField[] = []
  raw.forEach((value, index) => {
    const field = normalizeField(value, index)
    if (!field) return
    if (seen.has(field.id)) field.id = `${field.id}_${index}`
    seen.add(field.id)
    fields.push(field)
  })
  return fields.slice(0, 30)
}

const defaultStatusColor = (option: string, index: number): string => {
  if (/хочу|буду|want|later|очеред/i.test(option)) return STATUS_PALETTE[0]
  if (/брошен|отмен|удал/i.test(option)) return STATUS_PALETTE[3]
  if (/прочит|просмотр|пройд|посещ|приготов|готов|заверш|done/i.test(option)) {
    return STATUS_PALETTE[1]
  }
  if (/читаю|смотрю|играю|готовлю|процесс|план|начат/i.test(option)) return STATUS_PALETTE[2]
  return STATUS_PALETTE[index % STATUS_PALETTE.length]
}

const normalizeStatusColors = (
  raw: unknown,
  options: string[],
): Record<string, string> => {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const colors: Record<string, string> = {}
  options.forEach((option, index) => {
    const value = asString(source[option])
    colors[option] = /^#[0-9a-fA-F]{6}$/.test(value)
      ? value
      : defaultStatusColor(option, index)
  })
  return colors
}

const normalizeSection = (raw: unknown): SectionRecord | null => {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const id = asString(value.id).trim()
  const name = asString(value.name).trim()
  if (!id || !name) return null
  const statusOptions = asStringArray(value.status_options)
    .map((option) => option.trim())
    .filter(Boolean)
    .slice(0, 30)
  return {
    id: id.slice(0, 64),
    name: name.slice(0, 80),
    description: asString(value.description).trim().slice(0, 500),
    icon: asString(value.icon, 'folder').trim().slice(0, 40) || 'folder',
    color: /^#[0-9a-fA-F]{6}$/.test(asString(value.color)) ? asString(value.color) : DEFAULT_COLOR,
    status_label: asString(value.status_label, 'Статус').trim().slice(0, 40) || 'Статус',
    status_options: statusOptions.length ? statusOptions : DEFAULT_STATUS_OPTIONS,
    status_colors: normalizeStatusColors(
      value.status_colors,
      statusOptions.length ? statusOptions : DEFAULT_STATUS_OPTIONS,
    ),
    fields: normalizeFields(value.fields),
    created_at: asString(value.created_at, isoNow()),
    updated_at: asString(value.updated_at, isoNow()),
  }
}

const readDefinitions = (): SectionRecord[] => {
  const file = sectionsFile()
  if (!fs.existsSync(file)) {
    const initial = [defaultBooks()]
    writeDefinitions(initial)
    return initial
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<SectionsFile>
    const sections = Array.isArray(parsed.sections)
      ? parsed.sections.map(normalizeSection).filter((item): item is SectionRecord => Boolean(item))
      : []
    return sections
  } catch {
    return []
  }
}

const writeDefinitions = (sections: SectionRecord[]): void => {
  const file = sectionsFile()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const payload: SectionsFile = { version: 1, sections }
  fs.writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`, {
    mode: 0o600,
  })
}

const sectionFolder = (section: SectionRecord): string =>
  path.join(sectionsRoot(), `${slugify(section.name, 'section')}-${section.id.slice(0, 8)}`)

const resolveSectionFolder = (section: SectionRecord): string => {
  const direct = sectionFolder(section)
  if (fs.existsSync(direct)) return direct
  const suffix = `-${section.id.slice(0, 8)}`
  try {
    const match = fs
      .readdirSync(sectionsRoot(), { withFileTypes: true })
      .find((entry) => entry.isDirectory() && entry.name.endsWith(suffix))
    if (match) return path.join(sectionsRoot(), match.name)
  } catch {
    return direct
  }
  return direct
}

const countItems = (section: SectionRecord): number => {
  try {
    return fs
      .readdirSync(resolveSectionFolder(section), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md')).length
  } catch {
    return 0
  }
}

const toSection = (section: SectionRecord): Section => ({
  ...section,
  item_count: countItems(section),
})

const getSectionRecord = (id: string): SectionRecord => {
  const section = readDefinitions().find((item) => item.id === id)
  if (!section) throw new Error('Раздел не найден')
  return section
}

const normalizeValues = (
  section: SectionRecord,
  raw: Record<string, unknown> | undefined,
): Record<string, SectionValue> => {
  const values: Record<string, SectionValue> = {}
  for (const field of section.fields) {
    const value = raw?.[field.id]
    if (field.type === 'number') {
      const number = typeof value === 'number' ? value : Number(value)
      values[field.id] = Number.isFinite(number) ? number : null
    } else if (field.type === 'checkbox') {
      values[field.id] = Boolean(value)
    } else if (value === null || value === undefined) {
      values[field.id] = null
    } else {
      values[field.id] = String(value).slice(0, 20_000)
    }
    if (field.required) {
      const current = values[field.id]
      if (current === null || current === undefined || current === '') {
        throw new Error(`Заполните поле «${field.label}»`)
      }
    }
  }
  return values
}

const normalizeItem = (
  raw: Record<string, unknown>,
  body: string,
  sectionId: string,
): SectionItem | null => {
  const id = asString(raw.id).trim()
  const title = asString(raw.title).trim()
  if (!id || !title) return null
  const values: Record<string, SectionValue> = {}
  if (raw.values && typeof raw.values === 'object' && !Array.isArray(raw.values)) {
    for (const [key, value] of Object.entries(raw.values as Record<string, unknown>)) {
      if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        value === null
      ) {
        values[key] = value
      }
    }
  }
  return {
    id,
    section_id: sectionId,
    title,
    cover_url: asNullableString(raw.cover_url),
    status: asNullableString(raw.status),
    rating: asNullableNumber(raw.rating),
    verdict_md: body.trim(),
    tags: asStringArray(raw.tags)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 20),
    favorite: asBoolean(raw.favorite),
    values,
    created_at: asString(raw.created_at, isoNow()),
    updated_at: asString(raw.updated_at, isoNow()),
  }
}

const itemFiles = (section: SectionRecord): Map<string, string> => {
  const map = new Map<string, string>()
  for (const file of listMarkdown(resolveSectionFolder(section))) {
    const doc = readDoc(file)
    if (!doc) continue
    const id = asString(doc.data.id).trim()
    if (id) map.set(id, file)
  }
  return map
}

const writeItem = (section: SectionRecord, item: SectionItem, file?: string): string => {
  const folder = resolveSectionFolder(section)
  fs.mkdirSync(folder, { recursive: true })
  const target = file ?? path.join(folder, fileNameFor(item.title, item.id, 'item'))
  writeDoc(
    target,
    {
      id: item.id,
      type: 'section-item',
      section_id: item.section_id,
      title: item.title,
      cover_url: item.cover_url,
      status: item.status,
      rating: item.rating,
      tags: item.tags,
      favorite: item.favorite,
      values: item.values,
      created_at: item.created_at,
      updated_at: item.updated_at,
    },
    item.verdict_md,
  )
  return target
}

export const listSections = async (): Promise<Section[]> => {
  return readDefinitions()
    .map(toSection)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export const createSection = async (input: CreateSectionInput): Promise<Section> => {
  const now = isoNow()
  const statusOptions = (input.statusOptions ?? [])
    .map((option) => option.trim())
    .filter(Boolean)
    .slice(0, 30)
  const section: SectionRecord = {
    id: randomUUID(),
    name: input.name.trim(),
    description: input.description?.trim() ?? '',
    icon: input.icon?.trim() || 'folder',
    color: input.color ?? DEFAULT_COLOR,
    status_label: input.statusLabel?.trim() || 'Статус',
    status_options: statusOptions.length ? statusOptions : DEFAULT_STATUS_OPTIONS,
    status_colors: normalizeStatusColors(
      input.statusColors,
      statusOptions.length ? statusOptions : DEFAULT_STATUS_OPTIONS,
    ),
    fields: normalizeFields(input.fields),
    created_at: now,
    updated_at: now,
  }
  const sections = readDefinitions()
  sections.push(section)
  writeDefinitions(sections)
  fs.mkdirSync(sectionFolder(section), { recursive: true })
  return toSection(section)
}

export const updateSection = async (input: UpdateSectionInput): Promise<Section> => {
  const sections = readDefinitions()
  const section = sections.find((item) => item.id === input.id)
  if (!section) throw new Error('Раздел не найден')
  const previousFolder = resolveSectionFolder(section)
  if (input.name !== undefined) section.name = input.name.trim()
  if (input.description !== undefined) section.description = input.description.trim()
  if (input.icon !== undefined) section.icon = input.icon.trim() || 'folder'
  if (input.color !== undefined) section.color = input.color
  if (input.statusLabel !== undefined) section.status_label = input.statusLabel.trim() || 'Статус'
  if (input.statusOptions !== undefined) {
    const options = input.statusOptions
      .map((option) => option.trim())
      .filter(Boolean)
      .slice(0, 30)
    section.status_options = options.length ? options : DEFAULT_STATUS_OPTIONS
    section.status_colors = normalizeStatusColors(section.status_colors, section.status_options)
  }
  if (input.statusColors !== undefined) {
    section.status_colors = normalizeStatusColors(input.statusColors, section.status_options)
  }
  if (input.fields !== undefined) section.fields = normalizeFields(input.fields)
  section.updated_at = isoNow()
  const nextFolder = sectionFolder(section)
  if (previousFolder !== nextFolder) {
    if (fs.existsSync(previousFolder)) {
      fs.mkdirSync(path.dirname(nextFolder), { recursive: true })
      fs.renameSync(previousFolder, nextFolder)
    } else {
      fs.mkdirSync(nextFolder, { recursive: true })
    }
  }
  writeDefinitions(sections)
  return toSection(section)
}

export const removeSection = async (id: string): Promise<void> => {
  const sections = readDefinitions()
  const section = sections.find((item) => item.id === id)
  if (!section) return
  fs.rmSync(resolveSectionFolder(section), { recursive: true, force: true })
  writeDefinitions(sections.filter((item) => item.id !== id))
}

export const listSectionItems = async (sectionId: string): Promise<SectionItem[]> => {
  const section = getSectionRecord(sectionId)
  const items: SectionItem[] = []
  for (const file of listMarkdown(resolveSectionFolder(section))) {
    const doc = readDoc(file)
    if (!doc) continue
    const item = normalizeItem(doc.data, doc.body, sectionId)
    if (item) items.push(item)
  }
  return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export const createSectionItem = async (input: CreateSectionItemInput): Promise<SectionItem> => {
  const section = getSectionRecord(input.sectionId)
  const now = isoNow()
  const item: SectionItem = {
    id: randomUUID(),
    section_id: section.id,
    title: input.title.trim(),
    cover_url: input.coverUrl?.trim() || null,
    status: input.status?.trim() || null,
    rating:
      input.rating === null || input.rating === undefined
        ? null
        : Math.max(0, Math.min(5, input.rating)),
    verdict_md: input.verdictMd ?? '',
    tags: (input.tags ?? []).map((tag) => tag.trim()).filter(Boolean).slice(0, 20),
    favorite: input.favorite ?? false,
    values: normalizeValues(section, input.values),
    created_at: now,
    updated_at: now,
  }
  writeItem(section, item)
  return item
}

const findItem = (id: string): { section: SectionRecord; item: SectionItem; file: string } => {
  for (const section of readDefinitions()) {
    const files = itemFiles(section)
    const file = files.get(id)
    if (!file) continue
    const doc = readDoc(file)
    if (!doc) continue
    const item = normalizeItem(doc.data, doc.body, section.id)
    if (item) return { section, item, file }
  }
  throw new Error('Запись не найдена')
}

export const updateSectionItem = async (input: UpdateSectionItemInput): Promise<SectionItem> => {
  const found = findItem(input.id)
  const { section, item, file } = found
  if (input.title !== undefined) item.title = input.title.trim()
  if (input.coverUrl !== undefined) item.cover_url = input.coverUrl?.trim() || null
  if (input.status !== undefined) item.status = input.status?.trim() || null
  if (input.rating !== undefined) {
    item.rating = input.rating === null ? null : Math.max(0, Math.min(5, input.rating))
  }
  if (input.verdictMd !== undefined) item.verdict_md = input.verdictMd
  if (input.tags !== undefined) {
    item.tags = input.tags.map((tag) => tag.trim()).filter(Boolean).slice(0, 20)
  }
  if (input.favorite !== undefined) item.favorite = input.favorite
  if (input.values !== undefined) {
    item.values = normalizeValues(section, input.values as Record<string, unknown>)
  }
  item.updated_at = isoNow()
  writeItem(section, item, file)
  return item
}

export const removeSectionItem = async (id: string): Promise<void> => {
  const found = findItem(id)
  removeFile(found.file)
}
