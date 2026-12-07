import { globalShortcut } from 'electron'
import { timerService } from './services/timer'
import { showMainWindow } from './window'
import { log } from './logger'

export const registerShortcuts = (): void => {
  const toggle = (): void => {
    void timerService.toggle().catch((error) => {
      log.warn('Global timer shortcut failed', error)
      showMainWindow()
    })
  }

  const registeredToggle = globalShortcut.register('CommandOrControl+Shift+T', toggle)
  const registeredShow = globalShortcut.register('CommandOrControl+Shift+O', showMainWindow)
  log.info(
    `Global shortcuts: toggle=${registeredToggle ? 'ok' : 'unavailable'}, show=${registeredShow ? 'ok' : 'unavailable'}`,
  )
}

export const unregisterShortcuts = (): void => {
  globalShortcut.unregisterAll()
}
