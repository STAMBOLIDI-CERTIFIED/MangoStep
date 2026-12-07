import fs from 'node:fs'
import path from 'node:path'
import { app, dialog } from 'electron'
import { log } from '../logger'
import { importLegacyDump } from './import'
import { initVault, markInitialized, seedDefaults, vaultExists } from './store'

interface VaultConfig {
  path: string
}

const configPath = (): string => path.join(app.getPath('userData'), 'vault.json')
const dumpPath = (): string => path.join(app.getPath('userData'), 'legacy-dump.json')

const defaultPath = (): string => path.join(app.getPath('documents'), 'MangoStep')

export const readVaultPath = (): string | null => {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8')) as Partial<VaultConfig>
    return typeof raw.path === 'string' && raw.path.length > 0 ? raw.path : null
  } catch {
    return null
  }
}

export const writeVaultPath = (vaultPath: string): void => {
  fs.mkdirSync(path.dirname(configPath()), { recursive: true })
  fs.writeFileSync(configPath(), `${JSON.stringify({ path: vaultPath }, null, 2)}\n`, {
    mode: 0o600,
  })
}

const askForPath = async (fallbackOnCancel: boolean): Promise<string | null> => {
  const result = await dialog.showOpenDialog({
    title: 'Где хранить данные MangoStep?',
    message: 'Выберите папку для Markdown-файлов. Её можно открыть в Obsidian.',
    defaultPath: defaultPath(),
    buttonLabel: 'Выбрать папку',
    properties: ['openDirectory', 'createDirectory'],
  })
  if (result.canceled || !result.filePaths[0]) {
    log.info('Vault folder selection cancelled')
    return fallbackOnCancel ? defaultPath() : null
  }
  return result.filePaths[0]
}

export const chooseVaultPath = async (): Promise<string | null> => {
  const selected = await askForPath(false)
  if (selected) writeVaultPath(selected)
  return selected
}

export const prepareVault = async (isSmoke: boolean): Promise<string> => {
  let vaultPath = process.env.MANGOSTEP_VAULT?.trim() || ''
  if (!vaultPath && isSmoke) {
    vaultPath = path.join(app.getPath('userData'), 'vault')
  }
  if (!vaultPath) {
    vaultPath = readVaultPath() ?? (await askForPath(true)) ?? defaultPath()
    writeVaultPath(vaultPath)
  }

  fs.mkdirSync(vaultPath, { recursive: true })
  const imported = importLegacyDump(vaultPath, dumpPath())
  if (!imported) {
    initVault(vaultPath)
    if (!vaultExists(vaultPath)) markInitialized()
  }
  await seedDefaults()
  log.info(`Using Markdown vault ${vaultPath}`)
  return vaultPath
}
