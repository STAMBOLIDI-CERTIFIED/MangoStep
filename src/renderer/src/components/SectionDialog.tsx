import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { Section, SectionFieldType } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { sectionIcons, SectionIcon } from '@/components/section-icons'
import { sectionTemplates, type SectionTemplate } from '@/lib/sectionTemplates'
import { cn } from '@/lib/utils'

interface DraftField {
  key: string
  id?: string
  label: string
  type: SectionFieldType
  optionsText: string
  required: boolean
}

interface DraftStatus {
  key: string
  label: string
  color: string
}

const palette = ['#5B7CFF', '#3DD68C', '#F5A524', '#F45B69', '#A78BFA', '#22D3EE', '#FB923C']

const fieldTypes: { value: SectionFieldType; label: string }[] = [
  { value: 'text', label: 'Текст' },
  { value: 'longtext', label: 'Длинный текст' },
  { value: 'number', label: 'Число' },
  { value: 'date', label: 'Дата' },
  { value: 'select', label: 'Список' },
  { value: 'url', label: 'Ссылка' },
  { value: 'checkbox', label: 'Да / нет' },
]

const defaultStatuses = (): DraftStatus[] => [
  { key: 'status-want', label: 'Хочу', color: palette[0] },
  { key: 'status-progress', label: 'В процессе', color: palette[2] },
  { key: 'status-done', label: 'Готово', color: palette[1] },
]

const splitOptions = (value: string): string[] =>
  value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean)

const newField = (): DraftField => ({
  key: `field-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  label: '',
  type: 'text',
  optionsText: '',
  required: false,
})

const toDraftFields = (section: Section | null): DraftField[] =>
  section?.fields.map((field) => ({
    key: field.id,
    id: field.id,
    label: field.label,
    type: field.type,
    optionsText: field.options.join(', '),
    required: field.required,
  })) ?? []

const toDraftStatuses = (section: Section | null): DraftStatus[] => {
  if (!section) return defaultStatuses()
  return section.status_options.map((label, index) => ({
    key: `status-${index}-${label}`,
    label,
    color: section.status_colors[label] ?? palette[index % palette.length],
  }))
}

const fromTemplate = (template: SectionTemplate): DraftField[] =>
  template.fields.map((field, index) => ({
    key: `template-${template.id}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    label: field.label,
    type: field.type,
    optionsText: (field.options ?? []).join(', '),
    required: field.required ?? false,
  }))

export const SectionDialog = ({
  open,
  onOpenChange,
  section,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  section: Section | null
  onSaved?: (section: Section) => void
}): React.JSX.Element => {
  const createSection = useAppStore((state) => state.createSection)
  const updateSection = useAppStore((state) => state.updateSection)
  const removeSection = useAppStore((state) => state.removeSection)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState('book')
  const [color, setColor] = useState(palette[0])
  const [statusLabel, setStatusLabel] = useState('Статус')
  const [statuses, setStatuses] = useState<DraftStatus[]>(defaultStatuses)
  const [fields, setFields] = useState<DraftField[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(section?.name ?? '')
    setDescription(section?.description ?? '')
    setIcon(section?.icon ?? 'book')
    setColor(section?.color ?? palette[0])
    setStatusLabel(section?.status_label ?? 'Статус')
    setStatuses(toDraftStatuses(section))
    setFields(toDraftFields(section))
    setConfirmDelete(false)
    setBusy(false)
  }, [open, section])

  const applyTemplate = (template: SectionTemplate): void => {
    setName(template.label)
    setDescription(template.description)
    setIcon(template.icon)
    setColor(template.color)
    setStatusLabel(template.statusLabel)
    setStatuses(
      template.statuses.map((status, index) => ({
        key: `template-${template.id}-${index}`,
        label: status.label,
        color: status.color,
      })),
    )
    setFields(fromTemplate(template))
  }

  const patchField = (key: string, patch: Partial<DraftField>): void => {
    setFields((current) =>
      current.map((field) => (field.key === key ? { ...field, ...patch } : field)),
    )
  }

  const moveField = (index: number, delta: number): void => {
    setFields((current) => {
      const target = index + delta
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      const moved = next[index]
      next[index] = next[target]
      next[target] = moved
      return next
    })
  }

  const patchStatus = (key: string, patch: Partial<DraftStatus>): void => {
    setStatuses((current) =>
      current.map((status) => (status.key === key ? { ...status, ...patch } : status)),
    )
  }

  const save = async (): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    const payloadFields = fields
      .filter((field) => field.label.trim())
      .map((field) => ({
        id: field.id,
        label: field.label.trim(),
        type: field.type,
        options: splitOptions(field.optionsText),
        required: field.required,
      }))
    const statusOptions: string[] = []
    const statusColors: Record<string, string> = {}
    const seen = new Set<string>()
    for (const status of statuses) {
      const label = status.label.trim()
      if (!label || seen.has(label)) continue
      seen.add(label)
      statusOptions.push(label)
      statusColors[label] = status.color
    }
    const input = {
      name: name.trim(),
      description: description.trim(),
      icon,
      color,
      statusLabel: statusLabel.trim() || 'Статус',
      statusOptions,
      statusColors,
      fields: payloadFields,
    }
    const saved = section
      ? await updateSection({ id: section.id, ...input })
      : await createSection(input)
    setBusy(false)
    if (saved) {
      onSaved?.(saved)
      onOpenChange(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (!section || busy) return
    setBusy(true)
    const removed = await removeSection(section.id)
    setBusy(false)
    if (removed) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{section ? 'Настроить раздел' : 'Новый раздел'}</DialogTitle>
          <DialogDescription>
            Раздел задаёт поля и статусы для записей. Сами записи хранятся как Markdown-файлы.
          </DialogDescription>
        </DialogHeader>

        {!section && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">Шаблон</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {sectionTemplates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className={cn(
                    'flex items-start gap-2.5 rounded-md border border-border/70 p-2.5 text-left transition-colors hover:bg-secondary/40',
                    name === template.label && 'border-primary/50 bg-primary/5',
                  )}
                >
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: `${template.color}18`, color: template.color }}
                  >
                    <SectionIcon name={template.icon} className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium">{template.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">
                      {template.description}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Название</span>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Например, «Фильмы»"
              autoFocus
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Подпись статуса</span>
            <Input
              value={statusLabel}
              onChange={(event) => setStatusLabel(event.target.value)}
              placeholder="Статус"
            />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-muted-foreground">Описание</span>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Коротко о том, что хранится в разделе"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground">Статусы</div>
              <div className="text-[11px] text-muted-foreground/80">
                Порядок и цвет показываются в карточках и фильтрах.
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setStatuses((current) => [
                  ...current,
                  {
                    key: `status-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    label: '',
                    color: palette[current.length % palette.length],
                  },
                ])
              }
            >
              <Plus />
              Статус
            </Button>
          </div>
          <div className="space-y-2">
            {statuses.map((status) => (
              <div
                key={status.key}
                className="grid gap-2 rounded-md border border-border/70 bg-surface/30 p-2.5 sm:grid-cols-[1fr_44px_auto]"
              >
                <Input
                  value={status.label}
                  onChange={(event) => patchStatus(status.key, { label: event.target.value })}
                  placeholder="Название статуса"
                  className="h-8"
                />
                <input
                  type="color"
                  value={status.color}
                  onChange={(event) => patchStatus(status.key, { color: event.target.value })}
                  className="h-8 w-11 cursor-pointer rounded-md border border-border bg-card p-1"
                  aria-label={`Цвет статуса ${status.label || ''}`}
                />
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Удалить статус"
                  onClick={() =>
                    setStatuses((current) => current.filter((item) => item.key !== status.key))
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">Иконка</div>
          <div className="flex flex-wrap gap-1.5">
            {sectionIcons.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setIcon(item.id)}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  'flex size-9 items-center justify-center rounded-md border transition-colors',
                  icon === item.id
                    ? 'border-primary/60 bg-primary/10 text-primary'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                <item.icon className="size-4" />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">Цвет раздела</div>
          <div className="flex flex-wrap gap-2">
            {palette.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setColor(value)}
                className={cn(
                  'size-6 rounded-full border-2 transition-transform',
                  color === value
                    ? 'scale-110 border-foreground/70'
                    : 'border-transparent hover:scale-105',
                )}
                style={{ backgroundColor: value }}
                aria-label={`Цвет ${value}`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground">Дополнительные поля</div>
              <div className="text-[11px] text-muted-foreground/80">
                Заголовок, обложка, статус, оценка, теги, избранное и вердикт есть у каждой записи.
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setFields((current) => [...current, newField()])}>
              <Plus />
              Поле
            </Button>
          </div>

          {fields.length === 0 ? (
            <div className="rounded-md border border-dashed border-border px-3 py-5 text-center text-[11px] text-muted-foreground">
              Добавьте поля вроде «Автор», «Дата прочтения» или «Ссылка».
            </div>
          ) : (
            <div className="space-y-2">
              {fields.map((field, index) => (
                <div
                  key={field.key}
                  className="grid gap-2 rounded-md border border-border/70 bg-surface/30 p-2.5 sm:grid-cols-[auto_1fr_150px_auto]"
                >
                  <div className="flex items-center gap-0.5">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Переместить поле вверх"
                      disabled={index === 0}
                      onClick={() => moveField(index, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Переместить поле вниз"
                      disabled={index === fields.length - 1}
                      onClick={() => moveField(index, 1)}
                    >
                      <ArrowDown />
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    <Input
                      value={field.label}
                      onChange={(event) => patchField(field.key, { label: event.target.value })}
                      placeholder="Название поля"
                      className="h-8"
                    />
                    {field.type === 'select' && (
                      <Input
                        value={field.optionsText}
                        onChange={(event) =>
                          patchField(field.key, { optionsText: event.target.value })
                        }
                        placeholder="Варианты через запятую"
                        className="h-8"
                      />
                    )}
                  </div>
                  <NativeSelect
                    value={field.type}
                    onChange={(event) =>
                      patchField(field.key, {
                        type: event.target.value as SectionFieldType,
                      })
                    }
                    className="h-8"
                  >
                    {fieldTypes.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </NativeSelect>
                  <div className="flex items-center gap-1">
                    <label className="flex h-8 items-center gap-1.5 rounded-md border border-border/70 px-2 text-[11px] text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(event) =>
                          patchField(field.key, { required: event.target.checked })
                        }
                        className="size-3.5 accent-[#5B7CFF]"
                      />
                      Обязательное
                    </label>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Удалить поле"
                      onClick={() =>
                        setFields((current) => current.filter((item) => item.key !== field.key))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {section && confirmDelete && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Удалить раздел «{section.name}» вместе со всеми записями? Это действие нельзя отменить.
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Отмена
              </Button>
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove()}>
                Удалить раздел
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="border-t border-border/70 pt-3">
          {section && !confirmDelete && (
            <Button
              variant="ghost"
              className="mr-auto text-muted-foreground hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 />
              Удалить
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button disabled={!name.trim() || busy} onClick={() => void save()}>
            {section ? 'Сохранить' : 'Создать раздел'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
