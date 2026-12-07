import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Eye,
  Heart,
  ImagePlus,
  Link2,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react'
import type { Section, SectionItem, SectionValue } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { MarkdownPreview } from '@/components/MarkdownPreview'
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
import { cn } from '@/lib/utils'

type Mode = 'view' | 'edit'
type CoverTab = 'file' | 'url'

interface CropImage {
  element: HTMLImageElement
  width: number
  height: number
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Не удалось открыть изображение'))
    image.src = src
  })

const initialValues = (
  section: Section,
  item: SectionItem | null,
): Record<string, SectionValue> => {
  const values: Record<string, SectionValue> = {}
  for (const field of section.fields) {
    const value = item?.values[field.id]
    values[field.id] = value ?? (field.type === 'checkbox' ? false : '')
  }
  return values
}

const textValue = (value: SectionValue | undefined): string =>
  value === null || value === undefined ? '' : String(value)

const displayValue = (value: SectionValue | undefined): string => {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  return String(value)
}

const splitTags = (value: string): string[] =>
  value
    .split(/[,;\n]/)
    .map((tag) => tag.trim())
    .filter(Boolean)

export const SectionItemDialog = ({
  open,
  onOpenChange,
  section,
  item,
  initialMode = 'view',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  section: Section | null
  item: SectionItem | null
  initialMode?: Mode
}): React.JSX.Element | null => {
  const createSectionItem = useAppStore((state) => state.createSectionItem)
  const updateSectionItem = useAppStore((state) => state.updateSectionItem)
  const removeSectionItem = useAppStore((state) => state.removeSectionItem)
  const [mode, setMode] = useState<Mode>('edit')
  const [title, setTitle] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [status, setStatus] = useState('')
  const [rating, setRating] = useState('')
  const [verdictMd, setVerdictMd] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [favorite, setFavorite] = useState(false)
  const [values, setValues] = useState<Record<string, SectionValue>>({})
  const [preview, setPreview] = useState(false)
  const [coverFailed, setCoverFailed] = useState(false)
  const [coverTab, setCoverTab] = useState<CoverTab>('url')
  const [cropSource, setCropSource] = useState<string | null>(null)
  const [cropImage, setCropImage] = useState<CropImage | null>(null)
  const [cropName, setCropName] = useState('cover.jpg')
  const [cropZoom, setCropZoom] = useState(1)
  const [cropX, setCropX] = useState(0)
  const [cropY, setCropY] = useState(0)
  const [coverError, setCoverError] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<{ x: number; y: number; shiftX: number; shiftY: number } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !section) return
    setMode(item ? initialMode : 'edit')
    setTitle(item?.title ?? '')
    setCoverUrl(item?.cover_url ?? '')
    setStatus(item?.status ?? section.status_options[0] ?? '')
    setRating(item?.rating === null || item?.rating === undefined ? '' : String(item.rating))
    setVerdictMd(item?.verdict_md ?? '')
    setTagsText((item?.tags ?? []).join(', '))
    setFavorite(item?.favorite ?? false)
    setValues(initialValues(section, item))
    setPreview(false)
    setCoverFailed(false)
    setCoverTab(item ? (item.cover_url?.startsWith('mangostep-asset:') ? 'file' : 'url') : 'file')
    setCropSource(null)
    setCropImage(null)
    setCropName('cover.jpg')
    setCropZoom(1)
    setCropX(0)
    setCropY(0)
    setCoverError('')
    setDragActive(false)
    setConfirmDelete(false)
    setBusy(false)
  }, [open, section, item, initialMode])

  const previewUrl = useMemo(() => {
    const value = coverUrl.trim()
    return /^(https?:|mangostep-asset:|data:)/i.test(value) ? value : ''
  }, [coverUrl])

  const cropGeometry = useMemo(() => {
    if (!cropImage) return null
    const { width, height } = cropImage
    const baseCropWidth = Math.min(width, height * 0.75)
    const baseCropHeight = baseCropWidth / 0.75
    const cropWidth = Math.max(1, baseCropWidth / cropZoom)
    const cropHeight = Math.max(1, baseCropHeight / cropZoom)
    const maxX = Math.max(0, width - cropWidth)
    const maxY = Math.max(0, height - cropHeight)
    return {
      width,
      height,
      cropWidth,
      cropHeight,
      sourceX: maxX * ((cropX + 100) / 200),
      sourceY: maxY * ((cropY + 100) / 200),
    }
  }, [cropImage, cropZoom, cropX, cropY])

  if (!section) return null

  const setValue = (id: string, value: SectionValue): void => {
    setValues((current) => ({ ...current, [id]: value }))
  }

  const prepareCoverFile = async (file: File): Promise<void> => {
    setCoverError('')
    if (!file.type.startsWith('image/')) {
      setCoverError('Выберите изображение')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      setCoverError('Файл обложки больше 12 МБ')
      return
    }
    try {
      const dataUrl = await readFileAsDataUrl(file)
      const element = await loadImage(dataUrl)
      if (!element.naturalWidth || !element.naturalHeight) {
        setCoverError('Не удалось прочитать изображение')
        return
      }
      setCropSource(dataUrl)
      setCropImage({
        element,
        width: element.naturalWidth,
        height: element.naturalHeight,
      })
      setCropName(file.name || 'cover.jpg')
      setCropZoom(1)
      setCropX(0)
      setCropY(0)
      setCoverTab('file')
      setCoverFailed(false)
    } catch (error) {
      setCoverError(error instanceof Error ? error.message : 'Не удалось открыть изображение')
    }
  }

  const resetCrop = (): void => {
    setCropZoom(1)
    setCropX(0)
    setCropY(0)
  }

  const removeCover = (): void => {
    setCoverUrl('')
    setCropSource(null)
    setCropImage(null)
    setCoverError('')
    setCoverFailed(false)
  }

  const uploadCroppedCover = async (): Promise<string | null> => {
    if (!cropGeometry || !cropImage) return null
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 1200
    const context = canvas.getContext('2d')
    if (!context) return null
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(
      cropImage.element,
      cropGeometry.sourceX,
      cropGeometry.sourceY,
      cropGeometry.cropWidth,
      cropGeometry.cropHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9),
    )
    if (!blob) return null
    const data = new Uint8Array(await blob.arrayBuffer())
    const uploaded = await window.timetrack.sections.uploadCoverData({
      name: `${cropName.replace(/\.[^.]+$/, '') || 'cover'}.jpg`,
      data,
    })
    return uploaded?.url ?? null
  }

  const save = async (): Promise<void> => {
    if (!title.trim() || busy) return
    setBusy(true)
    let finalCoverUrl = coverUrl.trim() || null
    if (coverTab === 'file' && cropSource && cropImage) {
      try {
        const uploaded = await uploadCroppedCover()
        if (!uploaded) {
          setCoverError('Не удалось сохранить обложку')
          setBusy(false)
          return
        }
        finalCoverUrl = uploaded
      } catch (error) {
        setCoverError(
          error instanceof Error ? error.message : 'Не удалось сохранить обложку',
        )
        setBusy(false)
        return
      }
    }
    const nextValues: Record<string, SectionValue> = {}
    for (const field of section.fields) {
      const value = values[field.id]
      if (field.type === 'number') {
        nextValues[field.id] =
          value === '' || value === null || value === undefined ? null : Number(value)
      } else if (field.type === 'checkbox') {
        nextValues[field.id] = Boolean(value)
      } else {
        nextValues[field.id] =
          value === null || value === undefined || value === '' ? null : String(value)
      }
    }
    const input = {
      title: title.trim(),
      coverUrl: finalCoverUrl,
      status: status.trim() || null,
      rating: rating === '' ? null : Number(rating),
      verdictMd,
      tags: splitTags(tagsText),
      favorite,
      values: nextValues,
    }
    const saved = item
      ? await updateSectionItem({ id: item.id, ...input })
      : await createSectionItem({ sectionId: section.id, ...input })
    setBusy(false)
    if (saved) onOpenChange(false)
  }

  const remove = async (): Promise<void> => {
    if (!item || busy) return
    setBusy(true)
    const removed = await removeSectionItem(item.id)
    setBusy(false)
    if (removed) onOpenChange(false)
  }

  const statusColor = item?.status ? section.status_colors[item.status] : undefined
  const showCrop = mode === 'edit' && coverTab === 'file' && Boolean(cropSource && cropGeometry)

  const cover = (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-border/70 bg-secondary/40">
        <div
          className={cn(
            'relative flex aspect-[3/4] items-center justify-center overflow-hidden',
            showCrop && 'cursor-grab touch-none active:cursor-grabbing',
          )}
          onPointerDown={(event) => {
            if (!showCrop) return
            event.currentTarget.setPointerCapture(event.pointerId)
            dragRef.current = {
              x: event.clientX,
              y: event.clientY,
              shiftX: cropX,
              shiftY: cropY,
            }
          }}
          onPointerMove={(event) => {
            if (!showCrop || !dragRef.current) return
            event.preventDefault()
            const rect = event.currentTarget.getBoundingClientRect()
            const dx = ((event.clientX - dragRef.current.x) / rect.width) * 200
            const dy = ((event.clientY - dragRef.current.y) / rect.height) * 200
            setCropX(clamp(dragRef.current.shiftX - dx, -100, 100))
            setCropY(clamp(dragRef.current.shiftY - dy, -100, 100))
          }}
          onPointerUp={() => {
            dragRef.current = null
          }}
          onPointerCancel={() => {
            dragRef.current = null
          }}
        >
          {showCrop && cropSource && cropGeometry ? (
            <img
              src={cropSource}
              alt=""
              draggable={false}
              className="max-h-none max-w-none select-none"
              style={{
                position: 'absolute',
                width: `${(cropGeometry.width / cropGeometry.cropWidth) * 100}%`,
                height: `${(cropGeometry.height / cropGeometry.cropHeight) * 100}%`,
                left: `${(-cropGeometry.sourceX / cropGeometry.cropWidth) * 100}%`,
                top: `${(-cropGeometry.sourceY / cropGeometry.cropHeight) * 100}%`,
              }}
            />
          ) : previewUrl && !coverFailed ? (
            <img
              src={previewUrl}
              alt=""
              className="size-full object-cover"
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <div
              className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center"
              style={{ backgroundColor: `${section.color}16`, color: section.color }}
            >
              <span className="text-4xl font-semibold">{section.name.slice(0, 1)}</span>
              <span className="text-[11px] text-muted-foreground">Нет обложки</span>
            </div>
          )}
          {showCrop && (
            <span className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white backdrop-blur">
              Перетащите кадр
            </span>
          )}
        </div>
      </div>

      {mode === 'edit' && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1 rounded-md border border-border/70 p-0.5">
            <button
              type="button"
              onClick={() => setCoverTab('file')}
              className={cn(
                'flex h-7 items-center justify-center gap-1 rounded text-[11px] transition-colors',
                coverTab === 'file'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <ImagePlus className="size-3" />
              Файл
            </button>
            <button
              type="button"
              onClick={() => setCoverTab('url')}
              className={cn(
                'flex h-7 items-center justify-center gap-1 rounded text-[11px] transition-colors',
                coverTab === 'url'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Link2 className="size-3" />
              Ссылка
            </button>
          </div>

          {coverTab === 'file' ? (
            <div className="space-y-2">
              {!cropSource && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragActive(true)
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragActive(false)
                    const file = event.dataTransfer.files?.[0]
                    if (file) void prepareCoverFile(file)
                  }}
                  className={cn(
                    'flex w-full flex-col items-center gap-1 rounded-md border border-dashed px-3 py-5 text-center transition-colors',
                    dragActive
                      ? 'border-primary bg-primary/5 text-foreground'
                      : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                  )}
                >
                  <Upload className="size-4" />
                  <span className="text-[11px] font-medium">Перетащите изображение</span>
                  <span className="text-[10px]">или выберите файл · PNG, JPG, WEBP до 12 МБ</span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void prepareCoverFile(file)
                  event.target.value = ''
                }}
              />
              {cropSource && cropGeometry && (
                <div className="space-y-2 rounded-md border border-border/70 bg-surface/30 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Кроп 3:4
                    </span>
                    <button
                      type="button"
                      onClick={resetCrop}
                      className="flex items-center gap-1 text-[10px] text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <RotateCcw className="size-3" />
                      Сбросить
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="w-7">Зум</span>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.01}
                      value={cropZoom}
                      onChange={(event) => setCropZoom(Number(event.target.value))}
                      className="h-1 flex-1 accent-[#5B7CFF]"
                    />
                    <span className="w-8 text-right tabular">{cropZoom.toFixed(1)}x</span>
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCropSource(null)
                        setCropImage(null)
                        setCoverError('')
                      }}
                      className="h-7 flex-1 rounded border border-border text-[10px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      Отменить
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 flex-1 rounded border border-border text-[10px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      Заменить
                    </button>
                  </div>
                </div>
              )}
              {coverError && <p className="text-[11px] text-destructive">{coverError}</p>}
              {coverUrl && (
                <button
                  type="button"
                  onClick={removeCover}
                  className="flex items-center gap-1 text-[10px] text-muted-foreground transition-colors hover:text-destructive"
                >
                  <Trash2 className="size-3" />
                  Удалить обложку
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Input
                value={coverUrl}
                onChange={(event) => {
                  setCoverUrl(event.target.value)
                  setCoverFailed(false)
                  setCoverError('')
                }}
                placeholder="https://… обложка"
              />
              {coverError && <p className="text-[11px] text-destructive">{coverError}</p>}
              {coverUrl && (
                <button
                  type="button"
                  onClick={removeCover}
                  className="flex items-center gap-1 text-[10px] text-muted-foreground transition-colors hover:text-destructive"
                >
                  <Trash2 className="size-3" />
                  Удалить обложку
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === 'view'
              ? item?.title ?? 'Запись'
              : item
                ? 'Редактировать запись'
                : `Новая запись в «${section.name}»`}
          </DialogTitle>
          <DialogDescription>
            {mode === 'view'
              ? `Просмотр записи в разделе «${section.name}».`
              : 'Обложку можно загрузить файлом или указать внешнюю ссылку. Вердикт поддерживает Markdown.'}
          </DialogDescription>
        </DialogHeader>

        {mode === 'view' && item ? (
          <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
            {cover}
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start gap-2">
                {item.status && (
                  <span
                    className="rounded-full px-2.5 py-1 text-[11px] font-medium text-white"
                    style={{ backgroundColor: statusColor ?? '#5B7CFF' }}
                  >
                    {item.status}
                  </span>
                )}
                {item.rating !== null && item.rating > 0 && (
                  <span className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium">
                    <Star className="size-3 fill-[#F5C451] text-[#F5C451]" />
                    {item.rating} / 5
                  </span>
                )}
                {item.favorite && (
                  <span className="flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive">
                    <Heart className="size-3 fill-current" />
                    Избранное
                  </span>
                )}
              </div>

              {item.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border/70 px-2 py-0.5 text-[10px] text-muted-foreground"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {section.fields.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {section.fields.map((field) => (
                    <div key={field.id} className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
                        {field.label}
                      </div>
                      <div className="mt-0.5 truncate text-[13px]">
                        {displayValue(item.values[field.id])}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
                  Вердикт
                </div>
                <MarkdownPreview
                  content={item.verdict_md}
                  className="max-h-[260px] overflow-y-auto rounded-md border border-border/70 bg-surface/30 p-3"
                />
              </div>

              <div className="text-[10px] text-muted-foreground/70">
                Обновлено {new Date(item.updated_at).toLocaleString('ru-RU')}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
              {cover}
              <div className="space-y-3">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Название</span>
                  <Input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Название записи"
                    autoFocus
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">
                      {section.status_label}
                    </span>
                    <NativeSelect value={status} onChange={(event) => setStatus(event.target.value)}>
                      <option value="">Без статуса</option>
                      {section.status_options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">Оценка</span>
                    <NativeSelect value={rating} onChange={(event) => setRating(event.target.value)}>
                      <option value="">Без оценки</option>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <option key={value} value={value}>
                          {'★'.repeat(value)}
                          {'☆'.repeat(5 - value)}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                </div>

                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Теги</span>
                  <Input
                    value={tagsText}
                    onChange={(event) => setTagsText(event.target.value)}
                    placeholder="через запятую: классика, любимое"
                  />
                </label>

                <label className="flex h-9 items-center gap-2 rounded-md border border-border/70 px-3 text-[12px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={favorite}
                    onChange={(event) => setFavorite(event.target.checked)}
                    className="size-3.5 accent-[#F45B69]"
                  />
                  <Heart className="size-3.5 text-destructive" />
                  Добавить в избранное
                </label>

                {section.fields.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {section.fields.map((field) => {
                      const value = values[field.id]
                      if (field.type === 'checkbox') {
                        return (
                          <label
                            key={field.id}
                            className="flex h-9 items-center gap-2 rounded-md border border-border/70 px-3 text-[12px] text-muted-foreground"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(value)}
                              onChange={(event) => setValue(field.id, event.target.checked)}
                              className="size-3.5 accent-[#5B7CFF]"
                            />
                            {field.label}
                          </label>
                        )
                      }
                      if (field.type === 'select') {
                        return (
                          <label key={field.id} className="space-y-1.5">
                            <span className="text-xs font-medium text-muted-foreground">
                              {field.label}
                              {field.required && ' *'}
                            </span>
                            <NativeSelect
                              value={textValue(value)}
                              onChange={(event) => setValue(field.id, event.target.value)}
                            >
                              <option value="">—</option>
                              {field.options.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </NativeSelect>
                          </label>
                        )
                      }
                      if (field.type === 'longtext') {
                        return (
                          <label key={field.id} className="space-y-1.5 sm:col-span-2">
                            <span className="text-xs font-medium text-muted-foreground">
                              {field.label}
                              {field.required && ' *'}
                            </span>
                            <textarea
                              value={textValue(value)}
                              onChange={(event) => setValue(field.id, event.target.value)}
                              className="min-h-[72px] w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-[13px] outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                              placeholder={field.label}
                            />
                          </label>
                        )
                      }
                      return (
                        <label key={field.id} className="space-y-1.5">
                          <span className="text-xs font-medium text-muted-foreground">
                            {field.label}
                            {field.required && ' *'}
                          </span>
                          <Input
                            type={
                              field.type === 'number'
                                ? 'number'
                                : field.type === 'date'
                                  ? 'date'
                                  : field.type === 'url'
                                    ? 'url'
                                    : 'text'
                            }
                            value={textValue(value)}
                            onChange={(event) =>
                              setValue(
                                field.id,
                                field.type === 'number' && event.target.value !== ''
                                  ? Number(event.target.value)
                                  : event.target.value,
                              )
                            }
                            placeholder={field.label}
                          />
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-medium text-muted-foreground">Вердикт</div>
                <div className="flex items-center gap-1 rounded-md border border-border/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreview(false)}
                    className={cn(
                      'flex h-7 items-center gap-1 rounded px-2 text-[11px] transition-colors',
                      !preview ? 'bg-secondary text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    <Pencil className="size-3" />
                    Редактор
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreview(true)}
                    className={cn(
                      'flex h-7 items-center gap-1 rounded px-2 text-[11px] transition-colors',
                      preview ? 'bg-secondary text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    <Eye className="size-3" />
                    Просмотр
                  </button>
                </div>
              </div>
              {preview ? (
                <MarkdownPreview
                  content={verdictMd}
                  className="max-h-[240px] min-h-[120px] overflow-y-auto rounded-md border border-border/70 bg-surface/30 p-3"
                />
              ) : (
                <textarea
                  value={verdictMd}
                  onChange={(event) => setVerdictMd(event.target.value)}
                  className="min-h-[140px] w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-[13px] leading-relaxed outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  placeholder="Что запомнилось? Кому рекомендовать? Поддерживается Markdown."
                />
              )}
            </div>
          </>
        )}

        {item && confirmDelete && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Удалить «{item.title}»? Файл записи будет удалён.
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Отмена
              </Button>
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove()}>
                Удалить
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="border-t border-border/70 pt-3">
          {item && !confirmDelete && (
            <Button
              variant="ghost"
              className="mr-auto text-muted-foreground hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 />
              Удалить
            </Button>
          )}
          {mode === 'view' ? (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Закрыть
              </Button>
              <Button onClick={() => setMode('edit')}>
                <Pencil />
                Редактировать
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  if (item) setMode('view')
                  else onOpenChange(false)
                }}
              >
                Отмена
              </Button>
              <Button disabled={!title.trim() || busy} onClick={() => void save()}>
                {item ? 'Сохранить' : 'Добавить запись'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
