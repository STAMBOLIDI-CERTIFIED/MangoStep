import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import type {
  GitHubAccessInfo,
  GitHubBackupConfigView,
  GitHubBackupResult,
  GitHubRestoreResult,
  SaveGitHubBackupConfigInput,
} from '@shared/types'
import { log } from '../logger'

interface StoredSecret {
  encrypted?: string
  plain?: string
}

interface StoredConfig {
  repository: string
  branch: string
  path: string
  secret?: StoredSecret
  autoBackupEnabled?: boolean
  autoBackupIntervalMinutes?: number
  lastBackupAt?: string
  lastCommitSha?: string
  lastCommitUrl?: string
  lastBackupFiles?: number
  lastBackupBytes?: number
  lastBackupFingerprint?: string
  lastAutoBackupAt?: string
  lastAutoBackupCheckAt?: string
  lastAutoBackupError?: string
  lastRestoreAt?: string
  lastRestoreFiles?: number
  lastRestoreCommitSha?: string
  lastRestorePointPath?: string
}

interface GitHubRef {
  object: { sha: string }
}

interface GitHubCommit {
  sha: string
  html_url?: string
  tree: { sha: string }
}

interface GitHubTreeEntry {
  path: string
  type: string
  sha: string
}

interface GitHubTree {
  sha: string
  tree: GitHubTreeEntry[]
  truncated: boolean
}

interface GitHubRepository {
  private: boolean
  default_branch: string
}

interface GitHubUser {
  login: string
}

interface GitHubBlob {
  content: string
  encoding: string
  size: number
}

interface VaultFile {
  repoPath: string
  content: string
  binary: boolean
  bytes: number
}

interface VaultSnapshot {
  files: VaultFile[]
  fingerprint: string
}

const MAX_FILE_BYTES = 10 * 1024 * 1024
const DEFAULT_PATH = 'MangoStep'
const DEFAULT_BRANCH = 'main'
const DEFAULT_AUTO_INTERVAL_MINUTES = 30
const AUTO_CHECK_MS = 30_000
const PRESERVED_VAULT_ENTRIES = new Set(['.git', '.obsidian', '.DS_Store'])

type GitHubOperation = 'backup' | 'restore'

let activeOperation: GitHubOperation | null = null
let autoVaultRoot: string | null = null
let autoTimer: NodeJS.Timeout | null = null
let autoKickTimer: NodeJS.Timeout | null = null

const runExclusive = async <T>(operation: GitHubOperation, task: () => Promise<T>): Promise<T> => {
  if (activeOperation) {
    throw new Error('Другая операция с GitHub уже выполняется')
  }
  activeOperation = operation
  try {
    return await task()
  } finally {
    activeOperation = null
  }
}

class GitHubHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const apiBase = (): string =>
  (process.env.MANGOSTEP_GITHUB_API_URL ?? 'https://api.github.com').replace(/\/+$/, '')

const configFile = (): string => path.join(app.getPath('userData'), 'github-backup.json')

const normalizeAutoInterval = (value: number | undefined): number => {
  if (!Number.isFinite(value)) return DEFAULT_AUTO_INTERVAL_MINUTES
  return Math.max(5, Math.min(24 * 60, Math.round(value as number)))
}

const readStored = (): StoredConfig => {
  try {
    const raw = JSON.parse(fs.readFileSync(configFile(), 'utf8')) as Partial<StoredConfig>
    return {
      repository: typeof raw.repository === 'string' ? raw.repository : '',
      branch: typeof raw.branch === 'string' && raw.branch ? raw.branch : DEFAULT_BRANCH,
      path: typeof raw.path === 'string' && raw.path ? raw.path : DEFAULT_PATH,
      secret: raw.secret,
      autoBackupEnabled: raw.autoBackupEnabled === true,
      autoBackupIntervalMinutes: normalizeAutoInterval(raw.autoBackupIntervalMinutes),
      lastBackupAt: raw.lastBackupAt,
      lastCommitSha: raw.lastCommitSha,
      lastCommitUrl: raw.lastCommitUrl,
      lastBackupFiles: raw.lastBackupFiles,
      lastBackupBytes: raw.lastBackupBytes,
      lastBackupFingerprint: raw.lastBackupFingerprint,
      lastAutoBackupAt: raw.lastAutoBackupAt,
      lastAutoBackupCheckAt: raw.lastAutoBackupCheckAt,
      lastAutoBackupError: raw.lastAutoBackupError,
      lastRestoreAt: raw.lastRestoreAt,
      lastRestoreFiles: raw.lastRestoreFiles,
      lastRestoreCommitSha: raw.lastRestoreCommitSha,
      lastRestorePointPath: raw.lastRestorePointPath,
    }
  } catch {
    return {
      repository: '',
      branch: DEFAULT_BRANCH,
      path: DEFAULT_PATH,
      autoBackupEnabled: false,
      autoBackupIntervalMinutes: DEFAULT_AUTO_INTERVAL_MINUTES,
    }
  }
}

const writeStored = (config: StoredConfig): void => {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true })
  fs.writeFileSync(configFile(), `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 })
}

const parseRepository = (value: string): { owner: string; repo: string; full: string } => {
  const cleaned = value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '')
  const parts = cleaned.split('/')
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Укажите репозиторий в формате owner/repo')
  }
  const [owner, repo] = parts
  const valid = /^[A-Za-z0-9_.-]+$/
  if (!valid.test(owner) || !valid.test(repo)) {
    throw new Error('Некорректное имя GitHub-репозитория')
  }
  return { owner, repo, full: `${owner}/${repo}` }
}

const normalizePath = (value: string): string =>
  value
    .trim()
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '.' && part !== '..')
    .join('/')
    .slice(0, 200)

const normalizeBranch = (value: string): string => {
  const branch = value.trim()
  if (!branch || !/^[A-Za-z0-9._/-]+$/.test(branch) || branch.includes('..')) {
    throw new Error('Некорректное имя ветки')
  }
  return branch
}

const normalizeGitHubToken = (value: string): string => {
  const token = value.trim().replace(/^Bearer\s+/i, '')
  if (!token) throw new Error('Укажите GitHub-токен в настройках')
  if (!/^[\x21-\x7E]+$/.test(token)) {
    throw new Error(
      'GitHub-токен содержит недопустимые символы (кириллицу или пробелы). Скопируйте токен заново из GitHub.',
    )
  }
  return token
}

const encryptToken = (token: string): StoredSecret => {
  const normalized = normalizeGitHubToken(token)
  if (process.env.TIMETRACK_PLAIN_SECRETS === '1') return { plain: normalized }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Системное шифрование недоступно — не удалось сохранить токен')
  }
  return { encrypted: safeStorage.encryptString(normalized).toString('base64') }
}

const decryptToken = (secret?: StoredSecret): string | null => {
  if (!secret) return null
  if (secret.plain) return secret.plain
  if (!secret.encrypted) return null
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Системное шифрование недоступно — не удалось прочитать токен')
  }
  return safeStorage.decryptString(Buffer.from(secret.encrypted, 'base64'))
}

const requireToken = (stored: StoredConfig): string => {
  const token = decryptToken(stored.secret)
  if (!token) throw new Error('Укажите GitHub-токен в настройках')
  return normalizeGitHubToken(token)
}

export const getGitHubConfigView = (): GitHubBackupConfigView => {
  const stored = readStored()
  return {
    repository: stored.repository,
    branch: stored.branch,
    path: stored.path,
    hasToken: Boolean(stored.secret),
    autoBackupEnabled: stored.autoBackupEnabled === true,
    autoBackupIntervalMinutes: normalizeAutoInterval(stored.autoBackupIntervalMinutes),
    lastBackupAt: stored.lastBackupAt ?? null,
    lastCommitSha: stored.lastCommitSha ?? null,
    lastCommitUrl: stored.lastCommitUrl ?? null,
    lastBackupFiles: stored.lastBackupFiles ?? null,
    lastBackupBytes: stored.lastBackupBytes ?? null,
    lastAutoBackupAt: stored.lastAutoBackupAt ?? null,
    lastAutoBackupCheckAt: stored.lastAutoBackupCheckAt ?? null,
    lastAutoBackupError: stored.lastAutoBackupError ?? null,
    lastRestoreAt: stored.lastRestoreAt ?? null,
    lastRestoreFiles: stored.lastRestoreFiles ?? null,
    lastRestoreCommitSha: stored.lastRestoreCommitSha ?? null,
    lastRestorePointPath: stored.lastRestorePointPath ?? null,
  }
}

export const saveGitHubConfig = (
  input: SaveGitHubBackupConfigInput,
): GitHubBackupConfigView => {
  const repo = parseRepository(input.repository)
  const branch = normalizeBranch(input.branch ?? DEFAULT_BRANCH)
  const folder = normalizePath(input.path ?? DEFAULT_PATH) || DEFAULT_PATH
  const previous = readStored()
  const previousKey = `${previous.repository}#${previous.branch}#${previous.path}`
  const nextKey = `${repo.full}#${branch}#${folder}`
  const next: StoredConfig = {
    ...previous,
    repository: repo.full,
    branch,
    path: folder,
    autoBackupEnabled: input.autoBackupEnabled ?? previous.autoBackupEnabled ?? false,
    autoBackupIntervalMinutes: normalizeAutoInterval(
      input.autoBackupIntervalMinutes ?? previous.autoBackupIntervalMinutes,
    ),
  }
  if (previousKey !== nextKey) {
    delete next.lastBackupAt
    delete next.lastCommitSha
    delete next.lastCommitUrl
    delete next.lastBackupFiles
    delete next.lastBackupBytes
    delete next.lastBackupFingerprint
    delete next.lastAutoBackupAt
    delete next.lastAutoBackupCheckAt
    delete next.lastAutoBackupError
    delete next.lastRestoreAt
    delete next.lastRestoreFiles
    delete next.lastRestoreCommitSha
    delete next.lastRestorePointPath
  }
  if (input.clearToken) {
    delete next.secret
  } else {
    const token = input.token?.trim()
    if (token) next.secret = encryptToken(token)
  }
  writeStored(next)
  if (next.autoBackupEnabled) kickAutoBackup()
  return getGitHubConfigView()
}

export const getGitHubRepoUrl = (): string => {
  const stored = readStored()
  if (!stored.repository) throw new Error('Сначала укажите GitHub-репозиторий')
  const repo = parseRepository(stored.repository)
  return `https://github.com/${repo.full}`
}

const request = async <T>(
  token: string,
  method: string,
  route: string,
  body?: unknown,
): Promise<T> => {
  const response = await fetch(`${apiBase()}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'MangoStep',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text) as unknown
    } catch {
      payload = text
    }
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? String((payload as { message: unknown }).message)
        : text.slice(0, 300) || response.statusText
    throw new GitHubHttpError(response.status, `GitHub: ${message}`)
  }
  return payload as T
}

const getUser = (token: string): Promise<GitHubUser> => request(token, 'GET', '/user')

const getRepository = (token: string, owner: string, repo: string): Promise<GitHubRepository> =>
  request(token, 'GET', `/repos/${owner}/${repo}`)

const getRef = async (
  token: string,
  owner: string,
  repo: string,
  branch: string,
): Promise<GitHubRef | null> => {
  try {
    return await request<GitHubRef>(
      token,
      'GET',
      `/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    )
  } catch (error) {
    if (
      error instanceof GitHubHttpError &&
      (error.status === 404 || (error.status === 409 && /empty/i.test(error.message)))
    ) {
      return null
    }
    throw error
  }
}

const getCommit = (token: string, owner: string, repo: string, sha: string): Promise<GitHubCommit> =>
  request(token, 'GET', `/repos/${owner}/${repo}/git/commits/${sha}`)

const getTree = (token: string, owner: string, repo: string, sha: string): Promise<GitHubTree> =>
  request(token, 'GET', `/repos/${owner}/${repo}/git/trees/${sha}?recursive=1`)

const getBlob = (token: string, owner: string, repo: string, sha: string): Promise<GitHubBlob> =>
  request(token, 'GET', `/repos/${owner}/${repo}/git/blobs/${sha}`)

const createBlob = async (
  token: string,
  owner: string,
  repo: string,
  content: string,
): Promise<{ sha: string }> =>
  request(token, 'POST', `/repos/${owner}/${repo}/git/blobs`, {
    content,
    encoding: 'base64',
  })

const createTree = (
  token: string,
  owner: string,
  repo: string,
  tree: Array<Record<string, unknown>>,
  baseTree?: string,
): Promise<GitHubTree> =>
  request(token, 'POST', `/repos/${owner}/${repo}/git/trees`, {
    ...(baseTree ? { base_tree: baseTree } : {}),
    tree,
  })

const createCommit = (
  token: string,
  owner: string,
  repo: string,
  message: string,
  tree: string,
  parents: string[],
): Promise<GitHubCommit> =>
  request(token, 'POST', `/repos/${owner}/${repo}/git/commits`, {
    message,
    tree,
    ...(parents.length ? { parents } : {}),
  })

const createRef = (token: string, owner: string, repo: string, branch: string, sha: string) =>
  request(token, 'POST', `/repos/${owner}/${repo}/git/refs`, {
    ref: `refs/heads/${branch}`,
    sha,
  })

const encodeRepoPath = (value: string): string =>
  value
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/')

const initializeEmptyRepository = (
  token: string,
  owner: string,
  repo: string,
  folder: string,
  branch?: string,
): Promise<unknown> =>
  request(token, 'PUT', `/repos/${owner}/${repo}/contents/${encodeRepoPath(`${folder}/.mangostep-bootstrap`)}`, {
    message: 'MangoStep: initialize repository',
    content: Buffer.from('MangoStep backup\n', 'utf8').toString('base64'),
    ...(branch ? { branch } : {}),
  })

const updateRef = (token: string, owner: string, repo: string, branch: string, sha: string) =>
  request(token, 'PATCH', `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
    sha,
    force: false,
  })

const collectVaultManifest = (
  root: string,
  folder: string,
): { fingerprint: string } => {
  if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error('Папка хранилища не найдена')
  }
  const entries: Array<{ repoPath: string; bytes: number; mtimeMs: number }> = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (PRESERVED_VAULT_ENTRIES.has(entry.name)) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile()) {
        const stat = fs.statSync(full)
        const relative = path.relative(root, full).split(path.sep).join('/')
        entries.push({
          repoPath: `${folder}/${relative}`,
          bytes: stat.size,
          mtimeMs: Math.floor(stat.mtimeMs),
        })
      }
    }
  }
  walk(root)
  entries.sort((a, b) => a.repoPath.localeCompare(b.repoPath))
  const hash = createHash('sha1')
  hash.update(`${folder}\n`)
  for (const entry of entries) {
    hash.update(`${entry.repoPath}\0${entry.bytes}\0${entry.mtimeMs}\n`)
  }
  return { fingerprint: hash.digest('hex') }
}

const collectVaultSnapshot = (root: string, folder: string): VaultSnapshot => {
  if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error('Папка хранилища не найдена')
  }
  const files: VaultFile[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (PRESERVED_VAULT_ENTRIES.has(entry.name)) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile()) {
        const buffer = fs.readFileSync(full)
        if (buffer.length > MAX_FILE_BYTES) {
          throw new Error(`Файл слишком большой для резервной копии: ${full}`)
        }
        const relative = path.relative(root, full).split(path.sep).join('/')
        files.push({
          repoPath: `${folder}/${relative}`,
          content: buffer.includes(0) ? buffer.toString('base64') : buffer.toString('utf8'),
          binary: buffer.includes(0),
          bytes: buffer.length,
        })
      }
    }
  }
  walk(root)
  files.sort((a, b) => a.repoPath.localeCompare(b.repoPath))
  const hash = createHash('sha1')
  hash.update(`${folder}\n`)
  for (const file of files) {
    hash.update(`${file.repoPath}\0${file.bytes}\0`)
    hash.update(file.content)
    hash.update('\n')
  }
  return { files, fingerprint: hash.digest('hex') }
}

export const testGitHubAccess = async (): Promise<GitHubAccessInfo> => {
  const stored = readStored()
  const repo = parseRepository(stored.repository)
  const token = requireToken(stored)
  const user = await getUser(token)
  const repository = await getRepository(token, repo.owner, repo.repo)
  return {
    login: user.login,
    repository: repo.full,
    private: Boolean(repository.private),
    defaultBranch: repository.default_branch,
  }
}

const performBackup = async (
  vaultRoot: string,
  force: boolean,
): Promise<GitHubBackupResult | null> => {
  const stored = readStored()
  const repo = parseRepository(stored.repository)
  const token = requireToken(stored)
  const branch = normalizeBranch(stored.branch)
  const folder = normalizePath(stored.path) || DEFAULT_PATH
  const manifest = collectVaultManifest(vaultRoot, folder)

  if (!force && stored.lastBackupFingerprint === manifest.fingerprint) {
    log.info('GitHub auto backup skipped: no changes')
    return null
  }
  const snapshot = collectVaultSnapshot(vaultRoot, folder)

  const repository = await getRepository(token, repo.owner, repo.repo)
  let branchRef = await getRef(token, repo.owner, repo.repo, branch)
  let parentSha: string | null = branchRef?.object.sha ?? null
  if (!parentSha && repository.default_branch) {
    const defaultRef = await getRef(token, repo.owner, repo.repo, repository.default_branch)
    parentSha = defaultRef?.object.sha ?? null
  }
  if (!parentSha) {
    log.info('GitHub backup: repository is empty, initializing it via Contents API')
    await initializeEmptyRepository(
      token,
      repo.owner,
      repo.repo,
      folder,
      repository.default_branch || undefined,
    )
    branchRef = await getRef(token, repo.owner, repo.repo, branch)
    parentSha = branchRef?.object.sha ?? null
    if (!parentSha && repository.default_branch) {
      const defaultRef = await getRef(token, repo.owner, repo.repo, repository.default_branch)
      parentSha = defaultRef?.object.sha ?? null
    }
    if (!parentSha) throw new Error('Не удалось инициализировать пустой репозиторий GitHub')
  }
  const parent = await getCommit(token, repo.owner, repo.repo, parentSha)
  const baseTree = parent.tree.sha

  const files = snapshot.files
  const entries: Array<Record<string, unknown>> = []
  for (const file of files) {
    if (file.binary) {
      const blob = await createBlob(token, repo.owner, repo.repo, file.content)
      entries.push({
        path: file.repoPath,
        mode: '100644',
        type: 'blob',
        sha: blob.sha,
      })
    } else {
      entries.push({
        path: file.repoPath,
        mode: '100644',
        type: 'blob',
        content: file.content,
      })
    }
  }

  if (baseTree) {
    const remoteTree = await getTree(token, repo.owner, repo.repo, baseTree)
    if (!remoteTree.truncated) {
      const prefix = `${folder}/`
      const current = new Set(files.map((file) => file.repoPath))
      for (const entry of remoteTree.tree) {
        if (entry.type !== 'blob' || !entry.path.startsWith(prefix) || current.has(entry.path)) {
          continue
        }
        entries.push({
          path: entry.path,
          mode: '100644',
          type: 'blob',
          sha: null,
        })
      }
    } else {
      log.warn('GitHub backup: remote tree is truncated, skipped deletion pass')
    }
  }

  const tree = await createTree(token, repo.owner, repo.repo, entries, baseTree)
  const createdAt = new Date().toISOString()
  const message = `MangoStep backup: ${createdAt.slice(0, 16).replace('T', ' ')}`
  const commit = await createCommit(
    token,
    repo.owner,
    repo.repo,
    message,
    tree.sha,
    parentSha ? [parentSha] : [],
  )
  if (branchRef) {
    await updateRef(token, repo.owner, repo.repo, branch, commit.sha)
  } else {
    await createRef(token, repo.owner, repo.repo, branch, commit.sha)
  }

  const commitUrl = commit.html_url ?? `https://github.com/${repo.full}/commit/${commit.sha}`
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
  writeStored({
    ...stored,
    branch,
    path: folder,
    lastBackupAt: createdAt,
    lastCommitSha: commit.sha,
    lastCommitUrl: commitUrl,
    lastBackupFiles: files.length,
    lastBackupBytes: bytes,
    lastBackupFingerprint: manifest.fingerprint,
    lastAutoBackupError: undefined,
  })
  log.info(
    `GitHub backup ${repo.full}@${branch}/${folder}: ${files.length} files, commit ${commit.sha.slice(0, 7)}`,
  )
  return {
    commitSha: commit.sha,
    commitUrl,
    branch,
    path: folder,
    files: files.length,
    bytes,
    createdAt,
  }
}

export const backupToGitHub = async (vaultRoot: string): Promise<GitHubBackupResult> => {
  const result = await runExclusive('backup', () => performBackup(vaultRoot, true))
  if (!result) throw new Error('Не удалось создать резервную копию')
  return result
}

const createRestorePoint = (vaultRoot: string): string => {
  const base = path.join(app.getPath('userData'), 'restore-points')
  fs.mkdirSync(base, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const target = fs.mkdtempSync(path.join(base, `${stamp}-`))
  try {
    fs.cpSync(vaultRoot, target, { recursive: true })
    return target
  } catch (error) {
    fs.rmSync(target, { recursive: true, force: true })
    throw error
  }
}

const clearVaultExceptPreserved = (vaultRoot: string): void => {
  const clear = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (PRESERVED_VAULT_ENTRIES.has(entry.name)) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        clear(full)
        if (fs.readdirSync(full).length === 0) fs.rmdirSync(full)
      } else {
        fs.rmSync(full, { force: true })
      }
    }
  }
  clear(vaultRoot)
}

const performRestore = async (vaultRoot: string): Promise<GitHubRestoreResult> => {
  const stored = readStored()
  const repo = parseRepository(stored.repository)
  const token = requireToken(stored)
  const branch = normalizeBranch(stored.branch)
  const folder = normalizePath(stored.path) || DEFAULT_PATH

  const branchRef = await getRef(token, repo.owner, repo.repo, branch)
  if (!branchRef) throw new Error(`Ветка ${branch} не найдена в GitHub`)
  const commit = await getCommit(token, repo.owner, repo.repo, branchRef.object.sha)
  const tree = await getTree(token, repo.owner, repo.repo, commit.tree.sha)
  if (tree.truncated) {
    throw new Error('Дерево репозитория слишком большое — восстановление не поддерживается')
  }

  const prefix = `${folder}/`
  const entries = tree.tree.filter(
    (entry) => entry.type === 'blob' && entry.path.startsWith(prefix),
  )
  if (entries.length === 0) {
    throw new Error(`В папке ${folder} нет файлов для восстановления`)
  }

  const staging = fs.mkdtempSync(path.join(app.getPath('temp'), 'mangostep-restore-'))
  const stagingRoot = path.resolve(staging)
  let restorePointPath = ''
  let vaultTouched = false
  let bytes = 0

  try {
    for (const entry of entries) {
      const relative = entry.path.slice(prefix.length)
      const normalized = path.posix.normalize(relative)
      if (
        !relative ||
        normalized === '.' ||
        normalized.startsWith('../') ||
        path.posix.isAbsolute(normalized)
      ) {
        throw new Error(`Некорректный путь в GitHub: ${entry.path}`)
      }
      const target = path.resolve(stagingRoot, normalized)
      if (target !== stagingRoot && !target.startsWith(`${stagingRoot}${path.sep}`)) {
        throw new Error(`Некорректный путь в GitHub: ${entry.path}`)
      }
      const blob = await getBlob(token, repo.owner, repo.repo, entry.sha)
      const buffer =
        blob.encoding === 'base64'
          ? Buffer.from(blob.content, 'base64')
          : Buffer.from(blob.content, 'utf8')
      if (buffer.length > MAX_FILE_BYTES) {
        throw new Error(`Файл слишком большой для восстановления: ${entry.path}`)
      }
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, buffer)
      bytes += buffer.length
    }

    if (!fs.existsSync(vaultRoot) || !fs.statSync(vaultRoot).isDirectory()) {
      throw new Error('Папка хранилища не найдена')
    }
    restorePointPath = createRestorePoint(vaultRoot)
    vaultTouched = true
    clearVaultExceptPreserved(vaultRoot)
    fs.cpSync(staging, vaultRoot, { recursive: true })

    const createdAt = new Date().toISOString()
    const commitUrl =
      commit.html_url ?? `https://github.com/${repo.full}/commit/${commit.sha}`
    const fingerprint = collectVaultManifest(vaultRoot, folder).fingerprint
    writeStored({
      ...readStored(),
      lastRestoreAt: createdAt,
      lastRestoreFiles: entries.length,
      lastRestoreCommitSha: commit.sha,
      lastRestorePointPath: restorePointPath,
      lastBackupFingerprint: fingerprint,
      lastAutoBackupError: undefined,
    })
    log.info(
      `GitHub restore ${repo.full}@${branch}/${folder}: ${entries.length} files, commit ${commit.sha.slice(0, 7)}`,
    )
    return {
      commitSha: commit.sha,
      commitUrl,
      branch,
      path: folder,
      files: entries.length,
      bytes,
      createdAt,
      restorePointPath,
    }
  } catch (error) {
    if (vaultTouched && restorePointPath) {
      try {
        clearVaultExceptPreserved(vaultRoot)
        fs.cpSync(restorePointPath, vaultRoot, { recursive: true })
        log.warn('GitHub restore rolled back from local restore point')
      } catch (rollbackError) {
        log.error('GitHub restore rollback failed', rollbackError)
      }
    }
    throw error
  } finally {
    fs.rmSync(staging, { recursive: true, force: true })
  }
}

export const restoreFromGitHub = async (vaultRoot: string): Promise<GitHubRestoreResult> =>
  runExclusive('restore', () => performRestore(vaultRoot))

export const runAutoBackupIfDue = async (vaultRoot: string): Promise<void> => {
  const stored = readStored()
  if (!stored.autoBackupEnabled || !stored.repository || !stored.secret) return
  if (activeOperation) return

  const intervalMs = normalizeAutoInterval(stored.autoBackupIntervalMinutes) * 60_000
  const lastAttempt = Math.max(
    stored.lastAutoBackupCheckAt ? Date.parse(stored.lastAutoBackupCheckAt) : 0,
    stored.lastBackupAt ? Date.parse(stored.lastBackupAt) : 0,
  )
  if (Number.isFinite(lastAttempt) && Date.now() - lastAttempt < intervalMs) return

  const checkedAt = new Date().toISOString()
  writeStored({ ...readStored(), lastAutoBackupCheckAt: checkedAt, lastAutoBackupError: undefined })
  try {
    const result = await runExclusive('backup', () => performBackup(vaultRoot, false))
    if (result) {
      writeStored({
        ...readStored(),
        lastAutoBackupAt: result.createdAt,
        lastAutoBackupCheckAt: checkedAt,
        lastAutoBackupError: undefined,
      })
      log.info(`GitHub auto backup saved ${result.files} files`)
    } else {
      writeStored({
        ...readStored(),
        lastAutoBackupCheckAt: checkedAt,
        lastAutoBackupError: undefined,
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    writeStored({ ...readStored(), lastAutoBackupCheckAt: checkedAt, lastAutoBackupError: message })
    log.warn('GitHub auto backup failed', error)
  }
}

function kickAutoBackup(): void {
  if (!autoVaultRoot) return
  if (autoKickTimer) clearTimeout(autoKickTimer)
  autoKickTimer = setTimeout(() => {
    autoKickTimer = null
    if (!autoVaultRoot) return
    void runAutoBackupIfDue(autoVaultRoot).catch((error) => {
      log.warn('GitHub auto backup check failed', error)
    })
  }, 1_000)
}

export const startGitHubAutoBackup = (vaultRoot: string): void => {
  autoVaultRoot = vaultRoot
  if (autoTimer) return
  const tick = (): void => {
    if (!autoVaultRoot) return
    void runAutoBackupIfDue(autoVaultRoot).catch((error) => {
      log.warn('GitHub auto backup tick failed', error)
    })
  }
  autoTimer = setInterval(tick, AUTO_CHECK_MS)
  setTimeout(tick, 5_000)
}

export const stopGitHubAutoBackup = (): void => {
  if (autoTimer) clearInterval(autoTimer)
  if (autoKickTimer) clearTimeout(autoKickTimer)
  autoTimer = null
  autoKickTimer = null
  autoVaultRoot = null
}
