import { Menu, Tray, app, nativeImage } from 'electron'
import { timerElapsedSeconds } from '@shared/time'
import type { TimerStateView } from '@shared/types'
import { trayIconPath } from './db/paths'
import { timerService } from './services/timer'
import { showMainWindow } from './window'
import { log } from './logger'

let tray: Tray | null = null

const clock = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

const currentLabel = (state: TimerStateView | null): string => {
  if (!state?.task_id) return 'Таймер не запущен'
  const elapsed = clock(timerElapsedSeconds(state))
  const title = state.task_title ?? state.description ?? 'Задача'
  return `${elapsed} · ${title}`
}

const refreshMenu = (): void => {
  if (!tray) return
  const state = timerService.getCached()
  const items: Electron.MenuItemConstructorOptions[] = [
    { label: 'MangoStep', enabled: false },
    { label: currentLabel(state), enabled: false },
    { type: 'separator' },
    { label: 'Открыть MangoStep', click: () => showMainWindow() },
  ]

  if (state?.task_id) {
    if (state.segment_started_at) {
      items.push({ label: 'Пауза', click: () => void timerService.pause() })
    } else {
      items.push({ label: 'Продолжить', click: () => void timerService.resume() })
    }
    items.push({ label: 'Остановить', click: () => void timerService.stop() })
  }

  items.push({ type: 'separator' }, { label: 'Выход', click: () => app.quit() })
  tray.setContextMenu(Menu.buildFromTemplate(items))
}

export const tickTray = (): void => {
  if (!tray) return
  const state = timerService.getCached()
  const label = currentLabel(state)
  tray.setToolTip(`MangoStep — ${label}`)
  if (process.platform === 'darwin') {
    tray.setTitle(state?.task_id ? clock(timerElapsedSeconds(state)) : '')
  }
}

export const createTray = (): void => {
  try {
    const image = nativeImage.createFromPath(trayIconPath())
    if (image.isEmpty()) {
      log.warn(`Tray icon is empty: ${trayIconPath()}`)
      return
    }
    if (process.platform === 'darwin') image.setTemplateImage(true)
    tray = new Tray(image)
    tray.setToolTip('MangoStep')
    tray.on('click', () => showMainWindow())
    refreshMenu()
    tickTray()
  } catch (error) {
    log.warn('Could not create tray icon', error)
  }
}

export const refreshTray = (): void => {
  refreshMenu()
  tickTray()
}

export const destroyTray = (): void => {
  tray?.destroy()
  tray = null
}
