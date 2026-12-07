import { z } from 'zod'

const id = z.string().min(1).max(64)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)

export const taskStatus = z.enum(['backlog', 'in_progress', 'done'])

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  color: color.optional(),
})

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(240),
  projectId: id.nullable().optional(),
  estimateMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  priority: z.number().int().min(1).max(4).optional(),
  dueAt: z.string().min(1).nullable().optional(),
  notes: z.string().max(10_000).nullable().optional(),
  noteMd: z.string().max(250_000).nullable().optional(),
  tagIds: z.array(id).max(30).optional(),
})

export const updateTaskSchema = createTaskSchema.partial().extend({
  id,
  status: taskStatus.optional(),
})



export const createSkillSchema = z.object({
  name: z.string().trim().min(1).max(80),
  level: z.number().int().min(0).max(100).optional(),
  target: z.number().int().min(1).max(100).optional(),
  color: color.optional(),
})

export const updateSkillSchema = z.object({
  id,
  name: z.string().trim().min(1).max(80).optional(),
  level: z.number().int().min(0).max(100).optional(),
  target: z.number().int().min(1).max(100).optional(),
  color: color.optional(),
})

export const createHabitSchema = z.object({
  name: z.string().trim().min(1).max(120),
  color: color.optional(),
  targetPerWeek: z.number().int().min(1).max(7).optional(),
  skillId: id.nullable().optional(),
})

export const updateHabitSchema = z.object({
  id,
  name: z.string().trim().min(1).max(120).optional(),
  color: color.optional(),
  targetPerWeek: z.number().int().min(1).max(7).optional(),
  skillId: id.nullable().optional(),
})

export const toggleHabitDaySchema = z.object({
  id,
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export const startTimerSchema = z.object({
  taskId: id,
  description: z.string().max(500).optional(),
})

export const createEntrySchema = z.object({
  taskId: id.nullable().optional(),
  projectId: id.nullable().optional(),
  description: z.string().max(500).optional(),
  startedAt: z.string().min(1),
  endedAt: z.string().min(1),
  billable: z.boolean().optional(),
})

export const entryRangeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
})

export const pomodoroConfigSchema = z.object({
  workMinutes: z.number().int().min(1).max(180),
  breakMinutes: z.number().int().min(1).max(60),
  longBreakMinutes: z.number().int().min(1).max(120),
  cyclesBeforeLongBreak: z.number().int().min(1).max(12),
})

export const startPomodoroSchema = z.object({
  taskId: id,
  config: pomodoroConfigSchema.partial().optional(),
})

export const taskFilterSchema = z
  .object({
    status: z.union([taskStatus, z.literal('all')]).optional(),
    projectId: id.nullable().optional(),
  })
  .optional()

export const tagNameSchema = z.string().trim().min(1).max(40)

export const externalConfigSchema = z.object({
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65535),
  user: z.string().trim().min(1).max(100),
  password: z.string().max(500),
  database: z.string().trim().min(1).max(100),
  ssl: z.boolean().optional(),
})

export const timezoneSchema = z.string().min(1).max(100)

export const daysSchema = z.number().int().min(1).max(366)

const icalUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => /^https?:\/\//i.test(value), { message: 'Ссылка должна начинаться с http(s)://' })

export const calendarKind = z.enum(['local', 'ical'])

export const createCalendarSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    color: color.optional(),
    kind: calendarKind,
    icalUrl: icalUrl.nullable().optional(),
  })
  .refine((value) => value.kind !== 'ical' || Boolean(value.icalUrl), {
    message: 'Укажите ссылку iCal',
  })

export const updateCalendarSchema = z.object({
  id,
  name: z.string().trim().min(1).max(80).optional(),
  color: color.optional(),
  syncEnabled: z.boolean().optional(),
  icalUrl: icalUrl.nullable().optional(),
})

const eventTimes = (value: { startsAt: string; endsAt: string }): boolean =>
  new Date(value.endsAt).getTime() >= new Date(value.startsAt).getTime()

export const createEventSchema = z
  .object({
    calendarId: id,
    title: z.string().trim().min(1).max(300),
    description: z.string().max(50_000).nullable().optional(),
    location: z.string().max(500).nullable().optional(),
    startsAt: z.string().min(1),
    endsAt: z.string().min(1),
    allDay: z.boolean().optional(),
    color: color.nullable().optional(),
  })
  .refine(eventTimes, { message: 'Конец события раньше начала' })

export const updateEventSchema = z
  .object({
    id,
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().max(50_000).nullable().optional(),
    location: z.string().max(500).nullable().optional(),
    startsAt: z.string().min(1).optional(),
    endsAt: z.string().min(1).optional(),
    allDay: z.boolean().optional(),
    color: color.nullable().optional(),
  })
  .refine(
    (value) =>
      value.startsAt === undefined ||
      value.endsAt === undefined ||
      eventTimes({ startsAt: value.startsAt, endsAt: value.endsAt }),
    { message: 'Конец события раньше начала' },
  )

export const linkEventTaskSchema = z.object({
  id,
  taskId: id.nullable(),
})

export const createNoteSchema = z.object({
  title: z.string().trim().max(160).optional(),
  bodyMd: z.string().max(500_000).optional(),
  folder: z.string().trim().max(160).optional(),
})

export const updateNoteSchema = z.object({
  id,
  title: z.string().trim().max(160).optional(),
  bodyMd: z.string().max(500_000).optional(),
  pinned: z.boolean().optional(),
  folder: z.string().trim().max(160).optional(),
})

export const createNoteFolderSchema = z.object({
  name: z.string().trim().min(1).max(160),
})

export const renameNoteFolderSchema = z.object({
  folder: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(60),
})

export const removeNoteFolderSchema = z.object({
  folder: z.string().trim().min(1).max(160),
  recursive: z.boolean().optional(),
})

export const sectionFieldType = z.enum([
  'text',
  'longtext',
  'number',
  'date',
  'select',
  'url',
  'checkbox',
])

const sectionValueSchema = z.union([
  z.string().max(20_000),
  z.number(),
  z.boolean(),
  z.null(),
])

const sectionFieldSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  label: z.string().trim().min(1).max(80),
  type: sectionFieldType,
  options: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  required: z.boolean().optional(),
})

const sectionFieldsSchema = z.array(sectionFieldSchema).max(30).optional()

const sectionStatusOptionsSchema = z.array(z.string().trim().min(1).max(80)).max(30).optional()
const sectionStatusColorsSchema = z.record(z.string(), color).optional()
const sectionTagsSchema = z.array(z.string().trim().min(1).max(40)).max(20).optional()

export const createSectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(40).optional(),
  color: color.optional(),
  statusLabel: z.string().trim().min(1).max(40).optional(),
  statusOptions: sectionStatusOptionsSchema,
  statusColors: sectionStatusColorsSchema,
  fields: sectionFieldsSchema,
})

export const updateSectionSchema = z.object({
  id,
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(40).optional(),
  color: color.optional(),
  statusLabel: z.string().trim().min(1).max(40).optional(),
  statusOptions: sectionStatusOptionsSchema,
  statusColors: sectionStatusColorsSchema,
  fields: sectionFieldsSchema,
})

export const createSectionItemSchema = z.object({
  sectionId: id,
  title: z.string().trim().min(1).max(240),
  coverUrl: z.string().trim().max(2000).nullable().optional(),
  status: z.string().trim().max(80).nullable().optional(),
  rating: z.number().int().min(0).max(5).nullable().optional(),
  verdictMd: z.string().max(250_000).optional(),
  tags: sectionTagsSchema,
  favorite: z.boolean().optional(),
  values: z.record(z.string(), sectionValueSchema).optional(),
})

export const uploadCoverDataSchema = z.object({
  name: z.string().trim().min(1).max(200),
  data: z
    .custom<Uint8Array>((value) => value instanceof Uint8Array && value.byteLength > 0)
    .refine((value) => value.byteLength <= 12 * 1024 * 1024, 'Файл обложки больше 12 МБ'),
})

export const updateSectionItemSchema = z.object({
  id,
  title: z.string().trim().min(1).max(240).optional(),
  coverUrl: z.string().trim().max(2000).nullable().optional(),
  status: z.string().trim().max(80).nullable().optional(),
  rating: z.number().int().min(0).max(5).nullable().optional(),
  verdictMd: z.string().max(250_000).optional(),
  tags: sectionTagsSchema,
  favorite: z.boolean().optional(),
  values: z.record(z.string(), sectionValueSchema).optional(),
})

export const saveGitHubBackupConfigSchema = z.object({
  repository: z.string().trim().min(1).max(240),
  branch: z.string().trim().min(1).max(120).optional(),
  path: z.string().trim().max(200).optional(),
  token: z.string().trim().max(500).optional(),
  clearToken: z.boolean().optional(),
  autoBackupEnabled: z.boolean().optional(),
  autoBackupIntervalMinutes: z.number().int().min(5).max(1440).optional(),
})
