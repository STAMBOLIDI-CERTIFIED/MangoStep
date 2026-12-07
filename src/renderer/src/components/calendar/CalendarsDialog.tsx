import { useEffect, useState } from 'react'
import { CalendarPlus, ExternalLink, Link2, RefreshCw, Trash2 } from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { cn, plural } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const palette = ['#5B7CFF', '#3DD68C', '#F5A524', '#F45B69', '#A78BFA', '#22D3EE']

const formatSynced = (value: string | null): string => {
  if (!value) return 'ещё не синхронизирован'
  return `обновлён ${new Date(value).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

export const CalendarsDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element => {
  const calendars = useAppStore((state) => state.calendars)
  const createCalendar = useAppStore((state) => state.createCalendar)
  const removeCalendar = useAppStore((state) => state.removeCalendar)
  const syncCalendars = useAppStore((state) => state.syncCalendars)

  const [mode, setMode] = useState<'google' | 'local'>('google')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [color, setColor] = useState(palette[0])
  const [busy, setBusy] = useState(false)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setMode('google')
    setName('')
    setUrl('')
    setColor(palette[0])
    setBusy(false)
    setSyncingId(null)
    setConfirmId(null)
  }, [open])

  const add = async (): Promise<void> => {
    if (busy) return
    if (mode === 'google' && !url.trim()) return
    const label = name.trim() || (mode === 'google' ? 'Google' : 'Новый календарь')
    setBusy(true)
    const calendar = await createCalendar({
      name: label,
      color,
      kind: mode === 'google' ? 'ical' : 'local',
      icalUrl: mode === 'google' ? url.trim() : null,
    })
    if (calendar && mode === 'google') {
      setSyncingId(calendar.id)
      await syncCalendars(calendar.id)
      setSyncingId(null)
    }
    setBusy(false)
    if (calendar) {
      setName('')
      setUrl('')
      onOpenChange(false)
    }
  }

  const sync = async (id: string): Promise<void> => {
    setSyncingId(id)
    await syncCalendars(id)
    setSyncingId(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border/70 px-5 py-4 pr-12">
          <DialogTitle>Календари</DialogTitle>
          <DialogDescription>
            Локальные события и календари Google, подключённые по ссылке iCal.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[62vh] overflow-y-auto">
          <div className="border-b border-border/70 p-2">
            {calendars.length === 0 ? (
              <p className="px-3 py-4 text-xs text-muted-foreground">Календарей пока нет.</p>
            ) : (
              <ul className="space-y-1">
                {calendars.map((calendar) => (
                  <li key={calendar.id}>
                    {confirmId === calendar.id ? (
                      <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3.5 py-3">
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Удалить «{calendar.name}»? События этого календаря исчезнут из MangoStep
                          (в Google они останутся).
                        </p>
                        <div className="mt-2.5 flex justify-end gap-2">
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                            Отмена
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busy}
                            onClick={() => {
                              setBusy(true)
                              void removeCalendar(calendar.id).then(() => {
                                setBusy(false)
                                setConfirmId(null)
                              })
                            }}
                          >
                            Удалить
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="group flex items-center gap-3 rounded-lg px-3.5 py-2.5 transition-colors hover:bg-[rgb(var(--tint-rgb)_/_0.04)]">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: calendar.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium">{calendar.name}</span>
                            <span className="rounded-full border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {calendar.kind === 'ical' ? 'Google · iCal' : 'локальный'}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {calendar.event_count} {plural(calendar.event_count, 'событие', 'события', 'событий')} ·{' '}
                            {calendar.kind === 'ical'
                              ? calendar.last_error
                                ? `ошибка: ${calendar.last_error}`
                                : formatSynced(calendar.last_synced_at)
                              : 'только на этом устройстве'}
                          </div>
                        </div>
                        {calendar.kind === 'ical' && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Синхронизировать ${calendar.name}`}
                            disabled={syncingId === calendar.id}
                            onClick={() => void sync(calendar.id)}
                          >
                            <RefreshCw
                              className={cn(syncingId === calendar.id && 'animate-spin')}
                            />
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Удалить календарь ${calendar.name}`}
                          className="text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
                          onClick={() => setConfirmId(calendar.id)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 px-5 py-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Добавить календарь</h3>
              <div className="flex rounded-full border border-border/70 p-0.5">
                <button
                  type="button"
                  onClick={() => setMode('google')}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-colors',
                    mode === 'google'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Link2 className="size-3.5" />
                  Google iCal
                </button>
                <button
                  type="button"
                  onClick={() => setMode('local')}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-colors',
                    mode === 'local'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <CalendarPlus className="size-3.5" />
                  Локальный
                </button>
              </div>
            </div>

            {mode === 'google' && (
              <>
                <div className="rounded-lg border border-border/70 bg-surface/40 px-3.5 py-3">
                  <p className="text-xs font-medium">Как получить ссылку</p>
                  <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    <li>Откройте Google Календарь → Настройки.</li>
                    <li>Выберите нужный календарь в списке слева.</li>
                    <li>Прокрутите раздел «Интегрировать календарь».</li>
                    <li>Скопируйте «Секретный адрес в формате iCal».</li>
                  </ol>
                  <button
                    type="button"
                    onClick={() =>
                      void window.timetrack.app.openExternal(
                        'https://calendar.google.com/calendar/u/0/r/settings',
                      )
                    }
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    Открыть Google Календарь
                    <ExternalLink className="size-3" />
                  </button>
                </div>
                <Input
                  value={url}
                  onChange={(changed) => setUrl(changed.target.value)}
                  placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
                  className="h-9"
                />
                <p className="text-[11px] text-muted-foreground">
                  Ссылка даёт доступ на чтение — храните её как пароль. Импорт односторонний.
                </p>
              </>
            )}

            <div className="flex gap-2">
              <Input
                value={name}
                onChange={(changed) => setName(changed.target.value)}
                placeholder={mode === 'google' ? 'Название календаря (Google)' : 'Название календаря'}
                className="h-9 flex-1"
              />
              <div className="flex items-center gap-1.5">
                {palette.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setColor(value)}
                    className={cn(
                      'size-5 rounded-full border-2 transition-transform',
                      color === value ? 'scale-110 border-[rgb(var(--tint-rgb)_/_0.8)]' : 'border-transparent',
                    )}
                    style={{ backgroundColor: value }}
                    aria-label={`Цвет ${value}`}
                  />
                ))}
              </div>
            </div>

            <Button
              className="w-full"
              disabled={busy || (mode === 'google' && !url.trim())}
              onClick={() => void add()}
            >
              {busy ? 'Подключаю…' : mode === 'google' ? 'Подключить Google Календарь' : 'Создать календарь'}
            </Button>
          </div>
        </div>

        <DialogFooter className="border-t border-border/70 px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Закрыть
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
