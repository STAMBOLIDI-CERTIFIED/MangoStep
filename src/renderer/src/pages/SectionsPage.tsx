import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  CheckSquare,
  Heart,
  HeartOff,
  LayoutGrid,
  Library,
  List,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import type { Section, SectionItem } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { SectionDialog } from '@/components/SectionDialog'
import { SectionItemDialog } from '@/components/SectionItemDialog'
import { SectionIcon } from '@/components/section-icons'
import { sectionTemplates } from '@/lib/sectionTemplates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'

type SortMode = 'updated' | 'created' | 'title' | 'rating'
type ViewMode = 'grid' | 'list'
type ItemMode = 'view' | 'edit'

const sortLabels: Record<SortMode, string> = {
  updated: 'Сначала новые',
  created: 'Сначала добавленные',
  title: 'По названию',
  rating: 'По оценке',
}

const recordLabel = (count: number): string => {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return `${count} запись`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${count} записи`
  return `${count} записей`
}

const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })

const valueText = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  return String(value)
}

const plainText = (value: string): string => value.replace(/[#*_`>\[\]]/g, '').trim()

const FilterChip = ({
  children,
  onRemove,
}: {
  children: React.ReactNode
  onRemove: () => void
}): React.JSX.Element => (
  <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-card px-2 py-0.5 text-[10px] text-muted-foreground">
    {children}
    <button
      type="button"
      onClick={onRemove}
      aria-label="Убрать фильтр"
      className="flex size-4 items-center justify-center rounded-full text-muted-foreground/70 transition-colors hover:bg-secondary hover:text-foreground"
    >
      <X className="size-2.5" />
    </button>
  </span>
)

const Cover = ({
  section,
  item,
  className,
  iconClassName,
}: {
  section: Section
  item: SectionItem
  className: string
  iconClassName: string
}): React.JSX.Element => {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setFailed(false)
    setLoaded(false)
  }, [item.cover_url])

  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={{ backgroundColor: `${section.color}14` }}
    >
      {item.cover_url && !failed ? (
        <>
          {!loaded && (
            <div className="absolute inset-0 animate-pulse bg-secondary motion-reduce:animate-none" />
          )}
          <img
            src={item.cover_url}
            alt=""
            loading="lazy"
            className={cn(
              'size-full object-cover transition-opacity duration-300',
              loaded ? 'opacity-100' : 'opacity-0',
            )}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        </>
      ) : (
        <div
          className="flex size-full flex-col items-center justify-center gap-1"
          style={{ color: section.color }}
        >
          <SectionIcon name={section.icon} className={iconClassName} />
          <span className="text-[10px] font-medium text-muted-foreground">Нет обложки</span>
        </div>
      )}
    </div>
  )
}

const StatusBadge = ({
  section,
  status,
  className,
}: {
  section: Section
  status: string
  className?: string
}): React.JSX.Element => (
  <span
    className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium text-white', className)}
    style={{ backgroundColor: section.status_colors[status] ?? section.color }}
  >
    {status}
  </span>
)

const ItemCard = ({
  section,
  item,
  selected,
  onOpen,
  onEdit,
  onToggleSelect,
  onToggleFavorite,
}: {
  section: Section
  item: SectionItem
  selected: boolean
  onOpen: () => void
  onEdit: () => void
  onToggleSelect: () => void
  onToggleFavorite: () => void
}): React.JSX.Element => {
  const details = section.fields
    .map((field) => ({ label: field.label, value: valueText(item.values[field.id]) }))
    .filter((entry) => entry.value)
    .slice(0, 2)
  const extraTags = Math.max(0, item.tags.length - 3)

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:shadow-[0_10px_28px_rgba(15,23,42,0.09)] focus-within:ring-2 focus-within:ring-ring/40 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        selected && 'border-primary/50 ring-2 ring-primary/20',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col text-left focus-visible:outline-none"
        aria-label={`Открыть ${item.title}`}
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden">
          <Cover
            section={section}
            item={item}
            className="absolute inset-0"
            iconClassName="size-10 opacity-70"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
          <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
            {item.status ? <StatusBadge section={section} status={item.status} /> : <span />}
            <div className="flex items-center gap-1.5">
              {item.favorite && (
                <span className="flex size-6 items-center justify-center rounded-full bg-black/60 text-[#F45B69] backdrop-blur">
                  <Heart className="size-3 fill-current" />
                </span>
              )}
              {item.rating !== null && item.rating > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                  <Star className="size-2.5 fill-[#F5C451] text-[#F5C451]" />
                  {item.rating}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="line-clamp-2 min-h-[2.5em] text-[14px] font-semibold leading-snug">
            {item.title}
          </div>
          {details.length > 0 && (
            <div className="space-y-0.5">
              {details.map((detail) => (
                <div key={detail.label} className="flex gap-1.5 text-[11px] text-muted-foreground">
                  <span className="shrink-0 text-muted-foreground/70">{detail.label}:</span>
                  <span className="truncate">{detail.value}</span>
                </div>
              ))}
            </div>
          )}
          {item.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {item.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border/70 px-1.5 py-0.5 text-[9px] text-muted-foreground"
                >
                  #{tag}
                </span>
              ))}
              {extraTags > 0 && (
                <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[9px] text-muted-foreground">
                  +{extraTags}
                </span>
              )}
            </div>
          )}
          {item.verdict_md.trim() && (
            <p className="line-clamp-2 min-h-[2.6em] text-[11px] leading-relaxed text-muted-foreground">
              {plainText(item.verdict_md)}
            </p>
          )}
          <div className="mt-auto flex items-center justify-between pt-1 text-[10px] text-muted-foreground/70">
            <span>{shortDate(item.updated_at)}</span>
            <span className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none">
              Открыть
              <span aria-hidden="true">→</span>
            </span>
          </div>
        </div>
      </button>

      <label
        className={cn(
          'absolute left-2.5 top-2.5 z-20 flex size-6 cursor-pointer items-center justify-center rounded-md border border-white/40 bg-black/45 backdrop-blur transition-opacity',
          selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
        )}
        title="Выбрать запись"
      >
        <input
          type="checkbox"
          checked={selected}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onChange={onToggleSelect}
          className="size-3.5 accent-[#5B7CFF]"
          aria-label={`Выбрать ${item.title}`}
        />
      </label>

      <div className="absolute right-2.5 top-2.5 z-20 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
        <button
          type="button"
          onClick={onEdit}
          className="flex size-7 items-center justify-center rounded-md border border-white/15 bg-black/45 text-white/85 backdrop-blur transition-colors hover:bg-black/65 hover:text-white"
          title="Изменить"
          aria-label={`Изменить ${item.title}`}
        >
          <Pencil className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          className={cn(
            'flex size-7 items-center justify-center rounded-md border border-white/15 bg-black/45 backdrop-blur transition-colors hover:bg-black/65',
            item.favorite ? 'text-[#F45B69]' : 'text-white/85 hover:text-white',
          )}
          title={item.favorite ? 'Убрать из избранного' : 'В избранное'}
          aria-label={item.favorite ? 'Убрать из избранного' : 'В избранное'}
          aria-pressed={item.favorite}
        >
          <Heart className={cn('size-3.5', item.favorite && 'fill-current')} />
        </button>
      </div>
    </div>
  )
}

const ItemRow = ({
  section,
  item,
  selected,
  onOpen,
  onEdit,
  onToggleSelect,
  onToggleFavorite,
}: {
  section: Section
  item: SectionItem
  selected: boolean
  onOpen: () => void
  onEdit: () => void
  onToggleSelect: () => void
  onToggleFavorite: () => void
}): React.JSX.Element => (
  <div
    role="button"
    tabIndex={0}
    onClick={onOpen}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onOpen()
      }
    }}
    className={cn(
      'group grid cursor-pointer grid-cols-[auto_40px_minmax(0,1fr)_auto] items-center gap-3 border-b border-border/60 px-4 py-2.5 transition-colors last:border-0 hover:bg-secondary/30 focus-visible:bg-secondary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50',
      selected && 'bg-primary/5',
    )}
    aria-label={`Открыть ${item.title}`}
  >
    <input
      type="checkbox"
      checked={selected}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onChange={onToggleSelect}
      className="size-3.5 shrink-0 accent-[#5B7CFF]"
      aria-label={`Выбрать ${item.title}`}
    />
    <Cover
      section={section}
      item={item}
      className="h-[52px] w-10 shrink-0 rounded-md"
      iconClassName="size-4"
    />
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="truncate text-[13px] font-medium">{item.title}</span>
        {item.favorite && <Heart className="size-3 shrink-0 fill-current text-[#F45B69]" />}
      </div>
      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
        {item.tags.length > 0
          ? item.tags.map((tag) => `#${tag}`).join(' · ')
          : plainText(item.verdict_md) || '—'}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:hidden">
        {item.status && <StatusBadge section={section} status={item.status} />}
        {item.rating !== null && item.rating > 0 && (
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <Star className="size-3 fill-[#F5C451] text-[#F5C451]" />
            {item.rating}
          </span>
        )}
      </div>
    </div>
    <div className="hidden items-center gap-2 sm:flex">
      {item.status && <StatusBadge section={section} status={item.status} />}
      {item.rating !== null && item.rating > 0 && (
        <span className="hidden items-center gap-1 text-[11px] text-muted-foreground md:flex">
          <Star className="size-3 fill-[#F5C451] text-[#F5C451]" />
          {item.rating}
        </span>
      )}
      <span className="hidden w-16 text-right text-[10px] text-muted-foreground/70 lg:block">
        {shortDate(item.updated_at)}
      </span>
      <div className="flex w-[58px] justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onEdit()
          }}
          className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          title="Изменить"
          aria-label={`Изменить ${item.title}`}
        >
          <Pencil className="size-3" />
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onToggleFavorite()
          }}
          className={cn(
            'flex size-6 items-center justify-center rounded transition-colors hover:bg-secondary',
            item.favorite ? 'text-[#F45B69]' : 'text-muted-foreground hover:text-foreground',
          )}
          title={item.favorite ? 'Убрать из избранного' : 'В избранное'}
          aria-label={item.favorite ? 'Убрать из избранного' : 'В избранное'}
          aria-pressed={item.favorite}
        >
          <Heart className={cn('size-3', item.favorite && 'fill-current')} />
        </button>
      </div>
    </div>
  </div>
)

const TemplateGallery = ({ onPick }: { onPick: () => void }): React.JSX.Element => (
  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
    {sectionTemplates.map((template) => (
      <button
        key={template.id}
        type="button"
        onClick={onPick}
        className="group flex items-start gap-3 rounded-lg border border-border/70 bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-[0_8px_20px_rgba(15,23,42,0.06)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-md"
          style={{ backgroundColor: `${template.color}18`, color: template.color }}
        >
          <SectionIcon name={template.icon} className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[12px] font-medium">
            {template.label}
            <Plus className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
          </span>
          <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">
            {template.description}
          </span>
        </span>
      </button>
    ))}
  </div>
)

const SectionEmpty = ({
  section,
  onAdd,
}: {
  section: Section
  onAdd: () => void
}): React.JSX.Element => (
  <div className="rounded-xl border border-dashed border-border/80 bg-card px-6 py-10 text-center">
    <span
      className="mx-auto flex size-14 items-center justify-center rounded-xl"
      style={{ backgroundColor: `${section.color}16`, color: section.color }}
    >
      <SectionIcon name={section.icon} className="size-6" />
    </span>
    <h3 className="mt-3 text-[16px] font-semibold">Здесь пока пусто</h3>
    <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-muted-foreground">
      Добавьте первую запись в раздел «{section.name}». Поля и статусы можно изменить в настройках.
    </p>
    <div className="mt-3 flex flex-wrap justify-center gap-1.5">
      {section.fields.slice(0, 4).map((field) => (
        <span
          key={field.id}
          className="rounded-full border border-border/70 px-2 py-0.5 text-[10px] text-muted-foreground"
        >
          {field.label}
        </span>
      ))}
      {section.status_options.slice(0, 3).map((status) => (
        <span
          key={status}
          className="flex items-center gap-1.5 rounded-full border border-border/70 px-2 py-0.5 text-[10px] text-muted-foreground"
        >
          <span
            className="size-1.5 rounded-full"
            style={{ backgroundColor: section.status_colors[status] ?? section.color }}
          />
          {status}
        </span>
      ))}
      <span className="rounded-full border border-border/70 px-2 py-0.5 text-[10px] text-muted-foreground">
        #теги
      </span>
      <span className="rounded-full border border-border/70 px-2 py-0.5 text-[10px] text-muted-foreground">
        ★ оценка
      </span>
    </div>
    <Button className="mt-4" onClick={onAdd}>
      <Plus />
      Добавить запись
    </Button>
  </div>
)

const ItemsSkeleton = ({ view }: { view: ViewMode }): React.JSX.Element =>
  view === 'grid' ? (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-xl border border-border/70 bg-card"
        >
          <div className="aspect-[3/4] animate-pulse bg-secondary motion-reduce:animate-none" />
          <div className="space-y-2 p-4">
            <div className="h-4 w-3/4 animate-pulse rounded bg-secondary motion-reduce:animate-none" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-secondary motion-reduce:animate-none" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-secondary motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  ) : (
    <div className="overflow-hidden rounded-lg border border-border/70 bg-card" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-0"
        >
          <div className="size-3.5 shrink-0 animate-pulse rounded bg-secondary motion-reduce:animate-none" />
          <div className="h-[52px] w-10 shrink-0 animate-pulse rounded-md bg-secondary motion-reduce:animate-none" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-1/3 animate-pulse rounded bg-secondary motion-reduce:animate-none" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-secondary motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  )

export const SectionsPage = (): React.JSX.Element => {
  const sections = useAppStore((state) => state.sections)
  const sectionItems = useAppStore((state) => state.sectionItems)
  const sectionItemsSectionId = useAppStore((state) => state.sectionItemsSectionId)
  const refreshSectionItems = useAppStore((state) => state.refreshSectionItems)
  const sectionQuickAddId = useAppStore((state) => state.sectionQuickAddId)
  const clearSectionQuickAdd = useAppStore((state) => state.clearSectionQuickAdd)
  const activeId = useAppStore((state) => state.activeSectionId)
  const setActiveSectionId = useAppStore((state) => state.setActiveSectionId)
  const updateSectionItem = useAppStore((state) => state.updateSectionItem)
  const bulkUpdateSectionItems = useAppStore((state) => state.bulkUpdateSectionItems)
  const bulkRemoveSectionItems = useAppStore((state) => state.bulkRemoveSectionItems)
  const reducedMotion = useReducedMotion() ?? false
  const [sectionDialogOpen, setSectionDialogOpen] = useState(false)
  const [editingSection, setEditingSection] = useState<Section | null>(null)
  const [itemDialogOpen, setItemDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<SectionItem | null>(null)
  const [itemMode, setItemMode] = useState<ItemMode>('view')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sort, setSort] = useState<SortMode>('updated')
  const [view, setView] = useState<ViewMode>('grid')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [itemsLoading, setItemsLoading] = useState(false)

  const activeSection = useMemo(
    () => sections.find((section) => section.id === activeId) ?? null,
    [sections, activeId],
  )
  const items = useMemo(
    () => (sectionItemsSectionId === activeId ? sectionItems : []),
    [sectionItems, sectionItemsSectionId, activeId],
  )

  useEffect(() => {
    if (sections.length === 0) {
      if (activeId) setActiveSectionId(null)
      return
    }
    if (!activeId || !sections.some((section) => section.id === activeId)) {
      setActiveSectionId(sections[0].id)
    }
  }, [sections, activeId, setActiveSectionId])

  useEffect(() => {
    if (!activeId) {
      setItemsLoading(false)
      return
    }
    let cancelled = false
    setItemsLoading(true)
    void refreshSectionItems(activeId).finally(() => {
      if (!cancelled) setItemsLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [activeId, refreshSectionItems])

  useEffect(() => {
    setSelectedIds(new Set())
    setQuery('')
    setStatusFilter('all')
  }, [activeId])

  useEffect(() => {
    setSelectedIds((current) => {
      const valid = new Set(items.map((item) => item.id))
      const next = new Set([...current].filter((id) => valid.has(id)))
      return next.size === current.size ? current : next
    })
  }, [items])

  useEffect(() => {
    if (!sectionQuickAddId) return
    if (!sections.some((section) => section.id === sectionQuickAddId)) {
      clearSectionQuickAdd()
      return
    }
    if (activeId !== sectionQuickAddId) {
      setActiveSectionId(sectionQuickAddId)
      return
    }
    setEditingItem(null)
    setItemMode('edit')
    setItemDialogOpen(true)
    clearSectionQuickAdd()
  }, [sectionQuickAddId, sections, activeId, clearSectionQuickAdd, setActiveSectionId])

  const analytics = useMemo(() => {
    if (!activeSection) return null
    const rated = items.filter((item) => item.rating !== null && item.rating > 0)
    const averageRating = rated.length
      ? rated.reduce((sum, item) => sum + (item.rating ?? 0), 0) / rated.length
      : null
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    const addedThisMonth = items.filter((item) => new Date(item.created_at) >= monthStart).length
    const statusCounts = activeSection.status_options.map((status) => ({
      status,
      count: items.filter((item) => item.status === status).length,
      color: activeSection.status_colors[status] ?? activeSection.color,
    }))
    const noStatus = items.filter((item) => !item.status).length
    return {
      total: items.length,
      averageRating,
      addedThisMonth,
      statusCounts,
      noStatus,
    }
  }, [items, activeSection])

  const filtered = useMemo(() => {
    if (!activeSection) return []
    const q = query.trim().toLowerCase()
    const result = items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (!q) return true
      const haystack = [
        item.title,
        item.status ?? '',
        item.verdict_md,
        ...item.tags,
        ...activeSection.fields.map((field) => valueText(item.values[field.id])),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
    return result.sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'ru')
      if (sort === 'rating') return (b.rating ?? -1) - (a.rating ?? -1)
      if (sort === 'created') return b.created_at.localeCompare(a.created_at)
      return b.updated_at.localeCompare(a.updated_at)
    })
  }, [items, activeSection, query, statusFilter, sort])

  const openNewSection = (): void => {
    setEditingSection(null)
    setSectionDialogOpen(true)
  }

  const openSectionSettings = (): void => {
    if (!activeSection) return
    setEditingSection(activeSection)
    setSectionDialogOpen(true)
  }

  const openNewItem = (): void => {
    setEditingItem(null)
    setItemMode('edit')
    setItemDialogOpen(true)
  }

  const openItem = (item: SectionItem, mode: ItemMode = 'view'): void => {
    setEditingItem(item)
    setItemMode(mode)
    setItemDialogOpen(true)
  }

  const toggleFavorite = async (item: SectionItem): Promise<void> => {
    await updateSectionItem({ id: item.id, favorite: !item.favorite })
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (document.querySelector('[role="dialog"]')) return
      if (event.key.toLowerCase() === 'n' && activeSection) {
        event.preventDefault()
        setEditingItem(null)
        setItemMode('edit')
        setItemDialogOpen(true)
      }
      if (event.key === 'Escape' && selectedIds.size > 0) {
        setSelectedIds(new Set())
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [activeSection, selectedIds.size])

  const toggleSelect = (id: string): void => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = (): void => {
    setSelectedIds((current) => {
      if (current.size === filtered.length) return new Set()
      return new Set(filtered.map((item) => item.id))
    })
  }

  const bulkUpdate = async (patch: { status?: string | null; favorite?: boolean }): Promise<void> => {
    if (bulkBusy || selectedIds.size === 0) return
    setBulkBusy(true)
    const ok = await bulkUpdateSectionItems([...selectedIds], patch)
    setBulkBusy(false)
    if (ok) setSelectedIds(new Set())
  }

  const bulkRemove = async (): Promise<void> => {
    if (bulkBusy || selectedIds.size === 0) return
    if (!confirm(`Удалить выбранные записи (${selectedIds.size})?`)) return
    setBulkBusy(true)
    const ok = await bulkRemoveSectionItems([...selectedIds])
    setBulkBusy(false)
    if (ok) setSelectedIds(new Set())
  }

  const resetFilters = (): void => {
    setQuery('')
    setStatusFilter('all')
    setSort('updated')
  }

  const hasFilters = Boolean(query.trim()) || statusFilter !== 'all' || sort !== 'updated'
  const showSkeleton = Boolean(activeSection) && (itemsLoading || sectionItemsSectionId !== activeId)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Разделы"
        description="Личные коллекции с обложками, статусами и вердиктами. Книги, фильмы, места и всё, что захотите."
        action={
          <Button variant="outline" onClick={openNewSection}>
            <Plus />
            Новый раздел
          </Button>
        }
      />

      {sections.length === 0 ? (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-xl border border-border/70 bg-card px-6 py-8 text-center">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/5 to-transparent" />
            <div className="relative mx-auto flex max-w-xl flex-col items-center">
              <span className="flex size-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Library className="size-6" />
              </span>
              <h2 className="mt-3 text-[18px] font-semibold">Создайте первый раздел</h2>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                Книги, фильмы, игры, места или рецепты. Раздел задаёт поля и статусы, а записи
                хранятся как Markdown-файлы.
              </p>
              <Button className="mt-4" onClick={openNewSection}>
                <Plus />
                Создать раздел
              </Button>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <Sparkles className="size-3.5" />
              Начните с шаблона
            </div>
            <TemplateGallery onPick={openNewSection} />
          </div>
        </div>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {sections.map((section) => {
              const active = section.id === activeId
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSectionId(section.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex min-w-[190px] items-center gap-3 overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-all',
                    active
                      ? 'border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                      : 'border-transparent bg-secondary/30 hover:bg-secondary/50',
                  )}
                  style={
                    active
                      ? {
                          borderColor: `${section.color}55`,
                          boxShadow: `0 1px 2px ${section.color}16`,
                        }
                      : undefined
                  }
                >
                  {active && (
                    <span
                      className="absolute inset-y-2 left-0 w-0.5 rounded-full"
                      style={{ backgroundColor: section.color }}
                    />
                  )}
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: `${section.color}18`, color: section.color }}
                  >
                    <SectionIcon name={section.icon} className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{section.name}</span>
                    <span className="block text-[10px] text-muted-foreground">
                      {recordLabel(section.item_count)}
                    </span>
                  </span>
                </button>
              )
            })}
            <button
              type="button"
              onClick={openNewSection}
              className="flex min-w-[130px] items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2.5 text-[12px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <Plus className="size-3.5" />
              Раздел
            </button>
          </div>

          {activeSection && analytics && (
            <>
              <div
                className="relative overflow-hidden rounded-xl border border-border/70 bg-card p-5"
                style={{
                  background: `linear-gradient(135deg, ${activeSection.color}16 0%, transparent 64%)`,
                  borderColor: `${activeSection.color}30`,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span
                      className="flex size-12 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: `${activeSection.color}18`,
                        color: activeSection.color,
                      }}
                    >
                      <SectionIcon name={activeSection.icon} className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[17px] font-semibold">{activeSection.name}</h2>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                          {recordLabel(activeSection.item_count)}
                        </span>
                      </div>
                      {activeSection.description && (
                        <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">
                          {activeSection.description}
                        </p>
                      )}
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {activeSection.status_options.slice(0, 6).map((option) => {
                          const count =
                            analytics.statusCounts.find((entry) => entry.status === option)?.count ??
                            0
                          return (
                            <span
                              key={option}
                              className="flex items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-2 py-0.5 text-[10px] text-muted-foreground backdrop-blur"
                            >
                              <span
                                className="size-1.5 rounded-full"
                                style={{
                                  backgroundColor:
                                    activeSection.status_colors[option] ?? activeSection.color,
                                }}
                              />
                              {option}
                              {count > 0 && (
                                <span className="tabular text-muted-foreground/60">{count}</span>
                              )}
                            </span>
                          )
                        })}
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        <span>
                          Всего{' '}
                          <span className="font-medium tabular text-foreground">
                            {analytics.total}
                          </span>
                        </span>
                        <span>
                          Средняя оценка{' '}
                          <span className="font-medium tabular text-foreground">
                            {analytics.averageRating ? analytics.averageRating.toFixed(1) : '—'}
                          </span>
                        </span>
                        <span>
                          За месяц{' '}
                          <span className="font-medium tabular text-foreground">
                            +{analytics.addedThisMonth}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="outline" onClick={openSectionSettings}>
                      <Settings2 />
                      Настроить
                    </Button>
                    <Button onClick={openNewItem} title="Новая запись (N)">
                      <Plus />
                      Добавить запись
                    </Button>
                  </div>
                </div>
                {analytics.total > 0 && analytics.statusCounts.some((entry) => entry.count > 0) && (
                  <div className="mt-4 flex h-1.5 overflow-hidden rounded-full bg-secondary">
                    {analytics.statusCounts.map((entry) =>
                      entry.count > 0 ? (
                        <span
                          key={entry.status}
                          style={{
                            width: `${(entry.count / analytics.total) * 100}%`,
                            backgroundColor: entry.color,
                          }}
                          title={`${entry.status}: ${entry.count}`}
                        />
                      ) : null,
                    )}
                    {analytics.noStatus > 0 && (
                      <span
                        style={{
                          width: `${(analytics.noStatus / analytics.total) * 100}%`,
                          backgroundColor: 'hsl(var(--muted-foreground) / 0.28)',
                        }}
                        title={`Без статуса: ${analytics.noStatus}`}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="sticky top-0 z-20 overflow-hidden rounded-lg border border-border/70 bg-card/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur supports-[backdrop-filter]:bg-card/80">
                <div className="flex flex-wrap items-center gap-2 p-2.5">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Поиск по названию, тегам, полям…"
                      className="h-8 pl-8"
                    />
                  </div>
                  <NativeSelect
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="h-8 w-[170px]"
                  >
                    <option value="all">Все статусы</option>
                    {activeSection.status_options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortMode)}
                    className="h-8 w-[160px]"
                  >
                    {Object.entries(sortLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                  <div className="flex items-center gap-1 rounded-md border border-border/70 p-0.5">
                    <Button
                      size="icon-sm"
                      variant={view === 'grid' ? 'secondary' : 'ghost'}
                      aria-label="Сетка"
                      aria-pressed={view === 'grid'}
                      onClick={() => setView('grid')}
                    >
                      <LayoutGrid />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant={view === 'list' ? 'secondary' : 'ghost'}
                      aria-label="Список"
                      aria-pressed={view === 'list'}
                      onClick={() => setView('list')}
                    >
                      <List />
                    </Button>
                  </div>
                  {filtered.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={toggleSelectAll}>
                      <CheckSquare />
                      {selectedIds.size === filtered.length ? 'Снять выбор' : 'Выбрать все'}
                    </Button>
                  )}
                  <span className="text-[11px] text-muted-foreground" aria-live="polite">
                    {filtered.length === items.length
                      ? `${items.length}`
                      : `${filtered.length} из ${items.length}`}
                  </span>
                </div>
                {hasFilters && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 px-2.5 py-1.5">
                    <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
                      Фильтры
                    </span>
                    {query.trim() && (
                      <FilterChip onRemove={() => setQuery('')}>
                        Поиск: {query.trim()}
                      </FilterChip>
                    )}
                    {statusFilter !== 'all' && (
                      <FilterChip onRemove={() => setStatusFilter('all')}>
                        Статус: {statusFilter}
                      </FilterChip>
                    )}
                    {sort !== 'updated' && (
                      <FilterChip onRemove={() => setSort('updated')}>
                        Сортировка: {sortLabels[sort]}
                      </FilterChip>
                    )}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-auto text-[10px] text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Сбросить всё
                    </button>
                  </div>
                )}
              </div>

              {selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                  <span className="text-[12px] font-medium">Выбрано: {selectedIds.size}</span>
                  <NativeSelect
                    value=""
                    disabled={bulkBusy}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === '__none') void bulkUpdate({ status: null })
                      else if (value) void bulkUpdate({ status: value })
                    }}
                    className="h-8 w-[170px]"
                  >
                    <option value="">Изменить статус</option>
                    {activeSection.status_options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                    <option value="__none">Без статуса</option>
                  </NativeSelect>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdate({ favorite: true })}
                  >
                    <Heart />
                    В избранное
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdate({ favorite: false })}
                  >
                    <HeartOff />
                    Убрать
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={bulkBusy}
                    onClick={() => void bulkRemove()}
                  >
                    <Trash2 />
                    Удалить
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                    Сбросить
                  </Button>
                </div>
              )}

              {showSkeleton ? (
                <ItemsSkeleton view={view} />
              ) : items.length === 0 ? (
                <SectionEmpty section={activeSection} onAdd={openNewItem} />
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={<Search className="size-8" />}
                  title="Ничего не найдено"
                  description="Измените запрос или сбросьте фильтры."
                  action={
                    <Button variant="outline" onClick={resetFilters}>
                      Сбросить фильтры
                    </Button>
                  }
                />
              ) : view === 'grid' ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reducedMotion ? 0 : 0.18, ease: 'easeOut' }}
                    >
                      <ItemCard
                        section={activeSection}
                        item={item}
                        selected={selectedIds.has(item.id)}
                        onOpen={() => openItem(item)}
                        onEdit={() => openItem(item, 'edit')}
                        onToggleSelect={() => toggleSelect(item.id)}
                        onToggleFavorite={() => void toggleFavorite(item)}
                      />
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-border/70 bg-card">
                  <div className="hidden grid-cols-[auto_40px_minmax(0,1fr)_auto] items-center gap-3 border-b border-border/60 bg-card/95 px-4 py-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground backdrop-blur md:grid">
                    <span className="w-3.5" />
                    <span>Обложка</span>
                    <span>Название</span>
                    <span className="text-right">Статус / дата</span>
                  </div>
                  {filtered.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reducedMotion ? 0 : 0.16, ease: 'easeOut' }}
                    >
                      <ItemRow
                        section={activeSection}
                        item={item}
                        selected={selectedIds.has(item.id)}
                        onOpen={() => openItem(item)}
                        onEdit={() => openItem(item, 'edit')}
                        onToggleSelect={() => toggleSelect(item.id)}
                        onToggleFavorite={() => void toggleFavorite(item)}
                      />
                    </motion.div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      <SectionDialog
        open={sectionDialogOpen}
        onOpenChange={setSectionDialogOpen}
        section={editingSection}
        onSaved={(section) => setActiveSectionId(section.id)}
      />
      <SectionItemDialog
        open={itemDialogOpen}
        onOpenChange={setItemDialogOpen}
        section={activeSection}
        item={editingItem}
        initialMode={itemMode}
      />
    </div>
  )
}
