import { app } from 'electron'
import path from 'node:path'

const projectRoot = path.join(__dirname, '..', '..')

export const trayIconPath = (): string =>
  app.isPackaged
    ? path.join(process.resourcesPath, 'icons', 'trayTemplate.png')
    : path.join(projectRoot, 'resources', 'icons', 'trayTemplate.png')
