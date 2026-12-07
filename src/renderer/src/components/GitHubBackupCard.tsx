import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  GitBranch,
  History,
  Info,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import type {
  GitHubAccessInfo,
  GitHubBackupConfigView,
  GitHubBackupResult,
  GitHubRestoreResult,
} from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

const formatDate = (iso: string | null): string => {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))
}

const formatBytes = (bytes: number | null): string => {
  if (!bytes) return '0 Б'
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const GitHubBackupCard = (): React.JSX.Element => {
  const setNotice = useAppStore((state) => state.setNotice)
  const [config, setConfig] = useState<GitHubBackupConfigView | null>(null)
  const [repository, setRepository] = useState('')
  const [branch, setBranch] = useState('main')
  const [folder, setFolder] = useState('MangoStep')
  const [token, setToken] = useState('')
  const [autoEnabled, setAutoEnabled] = useState(false)
  const [autoInterval, setAutoInterval] = useState('30')
  const [busy, setBusy] = useState<'save' | 'test' | 'backup' | 'restore' | 'token' | null>(
    null,
  )
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<GitHubBackupResult | null>(null)
  const [restoreResult, setRestoreResult] = useState<GitHubRestoreResult | null>(null)
  const [access, setAccess] = useState<GitHubAccessInfo | null>(null)
  const [error, setError] = useState<string | null>(null)

  const applyConfig = (next: GitHubBackupConfigView): void => {
    setConfig(next)
    setRepository(next.repository)
    setBranch(next.branch)
    setFolder(next.path)
    setAutoEnabled(next.autoBackupEnabled)
    setAutoInterval(String(next.autoBackupIntervalMinutes))
    setToken('')
  }

  useEffect(() => {
    let cancelled = false
    window.timetrack.github
      .getConfig()
      .then((next) => {
        if (!cancelled) applyConfig(next)
      })
      .catch((cause) => {
        if (!cancelled) setError(messageOf(cause))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      window.timetrack.github
        .getConfig()
        .then((next) => setConfig(next))
        .catch(() => undefined)
    }, 30_000)
    return () => clearInterval(timer)
  }, [])

  const saveSettings = async (): Promise<GitHubBackupConfigView | null> => {
    if (!repository.trim()) {
      setError('Укажите репозиторий в формате owner/repo')
      return null
    }
    const next = await window.timetrack.github.saveConfig({
      repository,
      branch,
      path: folder,
      token: token || undefined,
      autoBackupEnabled: autoEnabled,
      autoBackupIntervalMinutes: Number(autoInterval),
    })
    applyConfig(next)
    setError(null)
    return next
  }

  const handleSave = async (): Promise<void> => {
    setBusy('save')
    try {
      await saveSettings()
      setNotice('Настройки GitHub сохранены')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const handleTest = async (): Promise<void> => {
    setBusy('test')
    try {
      const saved = await saveSettings()
      if (!saved) return
      const info = await window.timetrack.github.test()
      setAccess(info)
      setNotice('Доступ к GitHub подтверждён')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const handleBackup = async (): Promise<void> => {
    setBusy('backup')
    try {
      const saved = await saveSettings()
      if (!saved) return
      const next = await window.timetrack.github.backup()
      setResult(next)
      setRestoreResult(null)
      setAccess(null)
      applyConfig(await window.timetrack.github.getConfig())
      setNotice(`Прогресс сохранён в GitHub: ${next.files} файлов`)
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const handleRestore = async (): Promise<void> => {
    if (
      !window.confirm(
        'Восстановить vault из GitHub? Локальная версия будет заменена. Перед этим создам точку восстановления.',
      )
    ) {
      return
    }
    setBusy('restore')
    try {
      const next = await window.timetrack.github.restore()
      setRestoreResult(next)
      setResult(null)
      setAccess(null)
      setConfig(await window.timetrack.github.getConfig())
      setNotice(`Восстановлено ${next.files} файлов. Перезапускаю приложение…`)
      setTimeout(() => {
        void window.timetrack.settings.restart().catch(() => undefined)
      }, 1_200)
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const handleClearToken = async (): Promise<void> => {
    if (!window.confirm('Удалить сохранённый GitHub-токен?')) return
    setBusy('token')
    try {
      const next = await window.timetrack.github.saveConfig({
        repository,
        branch,
        path: folder,
        clearToken: true,
      })
      applyConfig(next)
      setAccess(null)
      setResult(null)
      setRestoreResult(null)
      setNotice('GitHub-токен удалён')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const openExternal = async (url: string | null): Promise<void> => {
    if (!url) return
    try {
      await window.timetrack.app.openExternal(url)
    } catch (cause) {
      setError(messageOf(cause))
    }
  }

  const openRepo = async (): Promise<void> => {
    try {
      await window.timetrack.github.openRepo()
    } catch (cause) {
      setError(messageOf(cause))
    }
  }

  const hasToken = Boolean(config?.hasToken || token.trim())
  const canBackup = Boolean(repository.trim()) && hasToken && busy === null
  const canRestore = Boolean(config?.repository) && hasToken && busy === null
  const lastCommitUrl = result?.commitUrl ?? config?.lastCommitUrl ?? null
  const lastCommitSha = result?.commitSha ?? config?.lastCommitSha ?? null
  const autoIntervalLabel = autoInterval === '1440' ? 'раз в сутки' : `каждые ${autoInterval} мин`
  const restoreFiles = restoreResult?.files ?? config?.lastRestoreFiles ?? null
  const restorePath = restoreResult?.restorePointPath ?? config?.lastRestorePointPath ?? null

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GitBranch className="size-4 text-muted-foreground" />
          <CardTitle>GitHub-резервная копия</CardTitle>
        </div>
        <Badge variant={hasToken ? 'success' : 'outline'}>
          {loading ? 'Загрузка…' : hasToken ? 'Токен сохранён' : 'Нужен токен'}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Репозиторий</label>
            <Input
              value={repository}
              disabled={busy !== null}
              onChange={(event) => setRepository(event.target.value)}
              placeholder="owner/repo"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Ветка</label>
            <Input
              value={branch}
              disabled={busy !== null}
              onChange={(event) => setBranch(event.target.value)}
              placeholder="main"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Папка в репозитории
            </label>
            <Input
              value={folder}
              disabled={busy !== null}
              onChange={(event) => setFolder(event.target.value)}
              placeholder="MangoStep"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Токен GitHub</label>
            <Input
              type="password"
              value={token}
              disabled={busy !== null}
              onChange={(event) => setToken(event.target.value)}
              placeholder={config?.hasToken ? 'Оставьте пустым, чтобы не менять' : 'ghp_…'}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/40 p-3 text-[11px] text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" />
          <span>
            Токен хранится зашифрованным локально и не попадает в vault или репозиторий. Нужен
            classic token с правом <code className="font-mono">repo</code> либо fine-grained token
            с доступом Contents: Read and write.
          </span>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/40 p-3 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <span>
            Служебные папки <code className="font-mono">.git</code> и{' '}
            <code className="font-mono">.obsidian</code> исключены из копии: плагины и настройки
            Obsidian остаются только на этом компьютере.
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/40 px-3 py-2.5">
          <div className="space-y-0.5">
            <div className="text-[12px] font-medium">Авто-бэкап</div>
            <div className="text-[11px] text-muted-foreground">
              Фоновая копия vault по расписанию. Копия без изменений пропускается.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NativeSelect
              className="h-8 w-[150px]"
              value={autoInterval}
              disabled={!autoEnabled || busy !== null}
              onChange={(event) => setAutoInterval(event.target.value)}
            >
              <option value="15">каждые 15 мин</option>
              <option value="30">каждые 30 мин</option>
              <option value="60">каждый час</option>
              <option value="180">каждые 3 часа</option>
              <option value="1440">раз в сутки</option>
            </NativeSelect>
            <label className="flex cursor-pointer items-center gap-2 text-[12px]">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={autoEnabled}
                disabled={busy !== null}
                onChange={(event) => setAutoEnabled(event.target.checked)}
              />
              Включено
            </label>
          </div>
        </div>

        {autoEnabled && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span>Авто: {autoIntervalLabel}</span>
            {config?.lastAutoBackupAt && (
              <span>· последняя копия {formatDate(config.lastAutoBackupAt)}</span>
            )}
            {!config?.lastAutoBackupAt && config?.lastAutoBackupCheckAt && (
              <span>· проверено {formatDate(config.lastAutoBackupCheckAt)}</span>
            )}
            {config?.lastAutoBackupError && (
              <span className="text-destructive">· {config.lastAutoBackupError}</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={!canBackup} onClick={() => void handleBackup()}>
            {busy === 'backup' ? (
              <Loader2 className="animate-spin" />
            ) : (
              <CloudUpload />
            )}
            Сохранить в GitHub
          </Button>
          <Button
            variant="outline"
            disabled={!canRestore}
            onClick={() => void handleRestore()}
          >
            {busy === 'restore' ? <Loader2 className="animate-spin" /> : <History />}
            Восстановить
          </Button>
          <Button
            variant="outline"
            disabled={!canBackup}
            onClick={() => void handleTest()}
          >
            {busy === 'test' ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
            Проверить доступ
          </Button>
          <Button
            variant="outline"
            disabled={!repository.trim() || busy !== null}
            onClick={() => void handleSave()}
          >
            {busy === 'save' ? <Loader2 className="animate-spin" /> : null}
            Сохранить настройки
          </Button>
          {config?.hasToken && (
            <Button
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void handleClearToken()}
            >
              <Trash2 />
              Удалить токен
            </Button>
          )}
          <Button
            variant="ghost"
            disabled={!config?.repository || busy !== null}
            onClick={() => void openRepo()}
          >
            <ExternalLink />
            Открыть репозиторий
          </Button>
        </div>

        {access && (
          <div className="rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-[11px] text-muted-foreground">
            Доступ: <span className="font-medium text-foreground">@{access.login}</span> ·{' '}
            {access.repository} · {access.private ? 'приватный' : 'публичный'} · ветка по
            умолчанию <span className="font-mono">{access.defaultBranch}</span>
          </div>
        )}

        {result ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[11px] text-success">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>
              Сохранено {result.files} файлов · {formatBytes(result.bytes)} ·{' '}
              {formatDate(result.createdAt)}
            </span>
            {lastCommitUrl && (
              <button
                type="button"
                className="font-mono underline underline-offset-2 hover:opacity-80"
                onClick={() => void openExternal(lastCommitUrl)}
              >
                {lastCommitSha?.slice(0, 7)}
              </button>
            )}
          </div>
        ) : (
          config?.lastBackupAt && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-[11px] text-muted-foreground">
              <span>
                Последняя копия: {formatDate(config.lastBackupAt)}
                {config.lastBackupFiles !== null ? ` · ${config.lastBackupFiles} файлов` : ''}
                {config.lastBackupBytes !== null
                  ? ` · ${formatBytes(config.lastBackupBytes)}`
                  : ''}
              </span>
              {lastCommitUrl && (
                <button
                  type="button"
                  className="font-mono text-foreground underline underline-offset-2 hover:opacity-80"
                  onClick={() => void openExternal(lastCommitUrl)}
                >
                  {lastCommitSha?.slice(0, 7)}
                </button>
              )}
            </div>
          )
        )}

        {(restoreResult || config?.lastRestoreAt) && (
          <div className="rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-[11px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <History className="size-3.5 shrink-0" />
              <span>
                {restoreResult
                  ? `Восстановлено ${restoreResult.files} файлов`
                  : `Последнее восстановление: ${formatDate(config?.lastRestoreAt ?? null)}`}
                {restoreResult
                  ? ` · ${formatBytes(restoreResult.bytes)} · ${formatDate(restoreResult.createdAt)}`
                  : restoreFiles !== null
                    ? ` · ${restoreFiles} файлов`
                    : ''}
              </span>
              {restoreResult && (
                <button
                  type="button"
                  className="font-mono text-foreground underline underline-offset-2 hover:opacity-80"
                  onClick={() => void openExternal(restoreResult.commitUrl)}
                >
                  {restoreResult.commitSha.slice(0, 7)}
                </button>
              )}
            </div>
            {restorePath && (
              <div className="mt-1 break-all font-mono text-[10px] text-muted-foreground/80">
                Точка восстановления: {restorePath}
              </div>
            )}
          </div>
        )}

        {error && <p className="text-[11px] leading-relaxed text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}
