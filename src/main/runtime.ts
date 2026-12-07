import type { AppInfo } from '@shared/types'

let appInfo: AppInfo | null = null

export const setAppInfo = (info: AppInfo): void => {
  appInfo = info
}

export const getAppInfo = (): AppInfo => {
  if (!appInfo) throw new Error('Application is not ready yet')
  return appInfo
}
