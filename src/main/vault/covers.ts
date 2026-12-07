import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { dialog, protocol } from 'electron'
import { getAppInfo } from '../runtime'
import type { UploadCoverDataInput } from '@shared/types'
import { slugify } from './doc'

const COVER_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'])
const MAX_COVER_BYTES = 12 * 1024 * 1024
const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mangostep-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
])

export const coversDir = (vaultPath: string): string =>
  path.join(vaultPath, 'Sections', '.covers')

export const chooseCover = async (): Promise<{ url: string; path: string } | null> => {
  const vaultPath = getAppInfo().vaultPath
  if (!vaultPath) throw new Error('Хранилище не готово')
  const result = await dialog.showOpenDialog({
    title: 'Выберите обложку',
    properties: ['openFile'],
    filters: [
      {
        name: 'Изображения',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'],
      },
    ],
  })
  if (result.canceled || !result.filePaths[0]) return null
  const source = result.filePaths[0]
  const extension = path.extname(source).toLowerCase()
  if (!COVER_EXTENSIONS.has(extension)) throw new Error('Неподдерживаемый формат изображения')
  const stat = await fsp.stat(source)
  if (stat.size > MAX_COVER_BYTES) throw new Error('Файл обложки больше 12 МБ')
  const dir = coversDir(vaultPath)
  await fsp.mkdir(dir, { recursive: true })
  const base = slugify(path.basename(source, extension), 'cover').slice(0, 32)
  const fileName = `${base}-${Date.now()}-${randomUUID().slice(0, 8)}${extension}`
  await fsp.copyFile(source, path.join(dir, fileName))
  return {
    url: `mangostep-asset://covers/${encodeURIComponent(fileName)}`,
    path: `Sections/.covers/${fileName}`,
  }
}

export const saveCoverData = async (
  input: UploadCoverDataInput,
): Promise<{ url: string; path: string }> => {
  const vaultPath = getAppInfo().vaultPath
  if (!vaultPath) throw new Error('Хранилище не готово')
  const extension = path.extname(input.name).toLowerCase()
  if (!COVER_EXTENSIONS.has(extension)) throw new Error('Неподдерживаемый формат изображения')
  if (input.data.byteLength > MAX_COVER_BYTES) throw new Error('Файл обложки больше 12 МБ')
  const dir = coversDir(vaultPath)
  await fsp.mkdir(dir, { recursive: true })
  const base = slugify(path.basename(input.name, extension), 'cover').slice(0, 32)
  const fileName = `${base}-${Date.now()}-${randomUUID().slice(0, 8)}${extension}`
  await fsp.writeFile(path.join(dir, fileName), input.data)
  return {
    url: `mangostep-asset://covers/${encodeURIComponent(fileName)}`,
    path: `Sections/.covers/${fileName}`,
  }
}

export const registerCoverProtocol = (): void => {
  protocol.handle('mangostep-asset', async (request) => {
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'covers') {
        return new Response('Not found', { status: 404 })
      }
      const fileName = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      if (
        !fileName ||
        fileName.includes('/') ||
        fileName.includes('\\') ||
        fileName.includes('..')
      ) {
        return new Response('Not found', { status: 404 })
      }
      const vaultPath = getAppInfo().vaultPath
      if (!vaultPath) return new Response('Not found', { status: 404 })
      const file = path.join(coversDir(vaultPath), fileName)
      if (!fs.existsSync(file)) return new Response('Not found', { status: 404 })
      const body = await fsp.readFile(file)
      return new Response(body, {
        headers: {
          'content-type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
          'cache-control': 'no-cache',
        },
      })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}
