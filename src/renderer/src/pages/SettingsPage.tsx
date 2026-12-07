import { useEffect, useMemo, useState } from 'react'
import {
  Database,
  FolderOpen,
  Info,
  Keyboard,
  Moon,
  Palette,
  RefreshCw,
  Sun,
} from 'lucide-react'
import { useAppStore } from '@/stores/useAppStore'
import { GitHubBackupCard } from '@/components/GitHubBackupCard'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { THEMES } from '@/lib/theme'
import { cn } from '@/lib/utils'

const fallbackZones = [
  'UTC',
  'Europe/Moscow',
  'Europe/Lisbon',
  'Europe/Berlin',
  'Europe/London',
  'Asia/Almaty',
  'Asia/Tbilisi',
  'Asia/Dubai',
  'America/New_York',
  'America/Los_Angeles',
]

const themeIcons = { light: Sun, dark: Moon } as const

const zoneList = (current?: string): string[] => {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }
  const supported = intl.supportedValuesOf?.('timeZone') ?? []
  const merged = new Set<string>([...fallbackZones, ...supported])
  if (current) merged.add(current)
  return Array.from(merged).sort((a, b) => a.localeCompare(b))
}

export const SettingsPage = (): React.JSX.Element => {
  const info = useAppStore((state) => state.info)
  const settings = useAppStore((state) => state.settings)
  const restart = useAppStore((state) => state.restart)
  const refreshSettings = useAppStore((state) => state.refreshSettings)
  const setDailyGoal = useAppStore((state) => state.setDailyGoal)
  const setTheme = useAppStore((state) => state.setTheme)
  const setError = useAppStore((state) => state.setError)
  const setNotice = useAppStore((state) => state.setNotice)

  const [tzBusy, setTzBusy] = useState(false)
  const [goal, setGoal] = useState('360')
  const [goalBusy, setGoalBusy] = useState(false)

  useEffect(() => {
    if (settings) setGoal(String(settings.dailyGoalMinutes))
  }, [settings])

  const zones = useMemo(() => zoneList(settings?.timezone), [settings?.timezone])

  const changeTimezone = async (timezone: string): Promise<void> => {
    setTzBusy(true)
    try {
      await window.timetrack.settings.setTimezone(timezone)
      await refreshSettings()
      setNotice('Часовой пояс обновлён')
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setTzBusy(false)
    }
  }

  const saveGoal = async (): Promise<void> => {
    const minutes = Math.round(Number(goal))
    if (!Number.isFinite(minutes) || minutes < 30 || minutes > 1440) {
      setError('Цель должна быть от 30 до 1440 минут')
      return
    }
    setGoalBusy(true)
    await setDailyGoal(minutes)
    setGoalBusy(false)
  }

  const changeVault = async (): Promise<void> => {
    try {
      const next = await window.timetrack.app.chooseVault()
      if (next) await restart()
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Настройки"
        description="Тема, Markdown-хранилище, GitHub-копия, часовой пояс и горячие клавиши."
        action={
          <Button variant="outline" onClick={() => void restart()}>
            <RefreshCw />
            Перезапустить
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <Palette className="size-4 text-muted-foreground" />
          <CardTitle>Оформление</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            {THEMES.map((option) => {
              const Icon = themeIcons[option.id]
              const active = (settings?.theme ?? 'light') === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  data-theme-option={option.id}
                  aria-pressed={active}
                  onClick={() => void setTheme(option.id)}
                  className={cn(
                    'group overflow-hidden rounded-lg border p-3 text-left transition-all',
                    active
                      ? 'border-primary/60 bg-primary/[0.06] ring-2 ring-primary/25'
                      : 'border-border/70 hover:border-border hover:bg-[rgb(var(--tint-rgb)_/_0.03)]',
                  )}
                >
                  <div
                    className="mb-3 flex h-12 items-center gap-1.5 rounded-lg border border-border/50 px-2"
                    style={{ background: option.preview[0] }}
                  >
                    <span
                      className="h-7 w-7 rounded-md ring-1 ring-inset ring-black/10"
                      style={{ background: option.preview[1] }}
                    />
                    <span
                      className="h-7 flex-1 rounded-md ring-1 ring-inset ring-black/10"
                      style={{ background: option.preview[1] }}
                    />
                    <span
                      className="size-3 rounded-full"
                      style={{ background: option.preview[2] }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <Icon className="size-3.5" style={{ color: option.preview[2] }} />
                    {option.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {option.description}
                  </div>
                </button>
              )
            })}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Тема применяется сразу и сохраняется автоматически.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            <CardTitle>Markdown-хранилище</CardTitle>
          </div>
          <Badge variant="success">Markdown</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 p-3">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Папка vault
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                {info?.vaultPath ?? info?.dataDir ?? '—'}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void window.timetrack.app.openDataDir()}
              >
                <FolderOpen />
                Открыть
              </Button>
              <Button variant="outline" size="sm" onClick={() => void changeVault()}>
                Сменить папку
              </Button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/40 p-3 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-success" />
            <span>
              Задачи, проекты и заметки хранятся отдельными .md файлами с YAML frontmatter. Время и
              события группируются по дням в папках Time/ и Events/. Vault можно открыть в
              Obsidian.
            </span>
          </div>
        </CardContent>
      </Card>

      <GitHubBackupCard />

      <Card>
        <CardHeader>
          <CardTitle>Часовой пояс</CardTitle>
        </CardHeader>
        <CardContent>
          <NativeSelect
            value={settings?.timezone ?? ''}
            disabled={tzBusy}
            onChange={(event) => void changeTimezone(event.target.value)}
            className="max-w-md"
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </NativeSelect>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Используется для группировки записей по дням и неделям.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Дневная цель</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="number"
              min={30}
              max={1440}
              step={15}
              value={goal}
              disabled={goalBusy}
              onChange={(event) => setGoal(event.target.value)}
              className="w-28"
            />
            <span className="text-xs text-muted-foreground">
              минут
              {Number.isFinite(Number(goal)) && Number(goal) > 0
                ? ` · ${(Number(goal) / 60).toFixed(1)} ч`
                : ''}
            </span>
            <Button
              variant="outline"
              disabled={goalBusy}
              className="ml-auto"
              onClick={() => void saveGoal()}
            >
              Сохранить
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Прогресс и серия дней подряд показываются на главной странице.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <Keyboard className="size-4 text-muted-foreground" />
            <CardTitle>Горячие клавиши</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <span className="text-muted-foreground">Старт/стоп текущей задачи</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                ⌘/Ctrl + Shift + T
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <span className="text-muted-foreground">Показать окно</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                ⌘/Ctrl + Shift + O
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <span className="text-muted-foreground">Командная палитра и поиск</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                ⌘/Ctrl + K
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <span className="text-muted-foreground">Задачи: новая / поиск / вид</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                N · / · B/L
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <span className="text-muted-foreground">Дневная заметка</span>
              <span className="text-[11px] text-muted-foreground">Кнопка «Дневник» или ⌘K</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <span className="text-muted-foreground">Календарь: сегодня / вид / новое</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                T · M W D A · N
              </kbd>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <Info className="size-4 text-muted-foreground" />
            <CardTitle>О приложении</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            <div className="flex justify-between">
              <span>Версия</span>
              <span className="font-medium text-foreground">{info?.version ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span>Платформа</span>
              <span className="font-medium text-foreground">{info?.platform ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span>Данные</span>
              <span className="font-medium text-foreground">локально</span>
            </div>
            <p className="pt-2 leading-relaxed">
              MangoStep: таймер, помодоро-фокус, задачи, проекты, теги, история, аналитика,
              календарь и экспорт CSV. Все данные — в Markdown-файлах.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
