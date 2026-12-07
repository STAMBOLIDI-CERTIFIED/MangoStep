import { contextBridge, ipcRenderer } from 'electron'
import type { PomodoroStateView, TimetrackApi, TimerStateView } from '../shared/types'

const api: TimetrackApi = {
  app: {
    getInfo: () => ipcRenderer.invoke('app:getInfo'),
    openDataDir: () => ipcRenderer.invoke('app:openDataDir'),
    chooseVault: () => ipcRenderer.invoke('app:chooseVault'),
    openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
  },
  github: {
    getConfig: () => ipcRenderer.invoke('github:getConfig'),
    saveConfig: (input) => ipcRenderer.invoke('github:saveConfig', input),
    test: () => ipcRenderer.invoke('github:test'),
    backup: () => ipcRenderer.invoke('github:backup'),
    restore: () => ipcRenderer.invoke('github:restore'),
    openRepo: () => ipcRenderer.invoke('github:openRepo'),
  },
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    create: (input) => ipcRenderer.invoke('projects:create', input),
    remove: (id) => ipcRenderer.invoke('projects:remove', id),
  },
  tags: {
    list: () => ipcRenderer.invoke('tags:list'),
    create: (name) => ipcRenderer.invoke('tags:create', name),
  },
  habits: {
    list: () => ipcRenderer.invoke('habits:list'),
    create: (input) => ipcRenderer.invoke('habits:create', input),
    update: (input) => ipcRenderer.invoke('habits:update', input),
    remove: (id) => ipcRenderer.invoke('habits:remove', id),
    toggleDay: (id, day) => ipcRenderer.invoke('habits:toggleDay', { id, day }),
  },
  skills: {
    list: () => ipcRenderer.invoke('skills:list'),
    create: (input) => ipcRenderer.invoke('skills:create', input),
    update: (input) => ipcRenderer.invoke('skills:update', input),
    remove: (id) => ipcRenderer.invoke('skills:remove', id),
  },
  tasks: {
    list: (filter) => ipcRenderer.invoke('tasks:list', filter),
    create: (input) => ipcRenderer.invoke('tasks:create', input),
    update: (input) => ipcRenderer.invoke('tasks:update', input),
    remove: (id) => ipcRenderer.invoke('tasks:remove', id),
    toggleDone: (id) => ipcRenderer.invoke('tasks:toggleDone', id),
  },
  timer: {
    get: () => ipcRenderer.invoke('timer:get'),
    start: (input) => ipcRenderer.invoke('timer:start', input),
    pause: () => ipcRenderer.invoke('timer:pause'),
    resume: () => ipcRenderer.invoke('timer:resume'),
    stop: () => ipcRenderer.invoke('timer:stop'),
    toggle: () => ipcRenderer.invoke('timer:toggle'),
    onUpdate: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, state: TimerStateView): void =>
        callback(state)
      ipcRenderer.on('timer:update', listener)
      return () => {
        ipcRenderer.removeListener('timer:update', listener)
      }
    },
  },
  entries: {
    list: (range) => ipcRenderer.invoke('entries:list', range),
    create: (input) => ipcRenderer.invoke('entries:create', input),
    remove: (id) => ipcRenderer.invoke('entries:remove', id),
    export: (range) => ipcRenderer.invoke('entries:export', range),
  },
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    folders: () => ipcRenderer.invoke('notes:folders'),
    createFolder: (name) => ipcRenderer.invoke('notes:createFolder', { name }),
    renameFolder: (folder, name) => ipcRenderer.invoke('notes:renameFolder', { folder, name }),
    removeFolder: (folder, recursive) =>
      ipcRenderer.invoke('notes:removeFolder', { folder, recursive }),
    create: (input) => ipcRenderer.invoke('notes:create', input),
    update: (input) => ipcRenderer.invoke('notes:update', input),
    remove: (id) => ipcRenderer.invoke('notes:remove', id),
  },
  sections: {
    list: () => ipcRenderer.invoke('sections:list'),
    create: (input) => ipcRenderer.invoke('sections:create', input),
    update: (input) => ipcRenderer.invoke('sections:update', input),
    remove: (id) => ipcRenderer.invoke('sections:remove', id),
    items: (sectionId) => ipcRenderer.invoke('sections:items', sectionId),
    createItem: (input) => ipcRenderer.invoke('sections:createItem', input),
    updateItem: (input) => ipcRenderer.invoke('sections:updateItem', input),
    removeItem: (id) => ipcRenderer.invoke('sections:removeItem', id),
    uploadCover: () => ipcRenderer.invoke('sections:uploadCover'),
    uploadCoverData: (input) => ipcRenderer.invoke('sections:uploadCoverData', input),
  },
  reports: {
    exportPdf: (range) => ipcRenderer.invoke('reports:exportPdf', range),
  },
  pomodoro: {
    get: () => ipcRenderer.invoke('pomodoro:get'),
    start: (input) => ipcRenderer.invoke('pomodoro:start', input),
    stop: () => ipcRenderer.invoke('pomodoro:stop'),
    skip: () => ipcRenderer.invoke('pomodoro:skip'),
    onUpdate: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, state: PomodoroStateView): void =>
        callback(state)
      ipcRenderer.on('pomodoro:update', listener)
      return () => {
        ipcRenderer.removeListener('pomodoro:update', listener)
      }
    },
  },
  stats: {
    summary: () => ipcRenderer.invoke('stats:summary'),
    daily: (days) => ipcRenderer.invoke('stats:daily', days),
    byProject: (days) => ipcRenderer.invoke('stats:byProject', days),
    streak: () => ipcRenderer.invoke('stats:streak'),
  },
  calendars: {
    list: () => ipcRenderer.invoke('calendars:list'),
    create: (input) => ipcRenderer.invoke('calendars:create', input),
    update: (input) => ipcRenderer.invoke('calendars:update', input),
    remove: (id) => ipcRenderer.invoke('calendars:remove', id),
    sync: (id) => ipcRenderer.invoke('calendars:sync', id),
    syncAll: () => ipcRenderer.invoke('calendars:syncAll'),
  },
  events: {
    list: (range) => ipcRenderer.invoke('events:list', range),
    upcoming: (limit) => ipcRenderer.invoke('events:upcoming', limit),
    create: (input) => ipcRenderer.invoke('events:create', input),
    update: (input) => ipcRenderer.invoke('events:update', input),
    remove: (id) => ipcRenderer.invoke('events:remove', id),
    linkTask: (id, taskId) => ipcRenderer.invoke('events:linkTask', { id, taskId }),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setTimezone: (timezone) => ipcRenderer.invoke('settings:setTimezone', timezone),
    setDailyGoal: (minutes) => ipcRenderer.invoke('settings:setDailyGoal', minutes),
    setTheme: (theme) => ipcRenderer.invoke('settings:setTheme', theme),
    restart: () => ipcRenderer.invoke('settings:restart'),
  },
}

contextBridge.exposeInMainWorld('timetrack', api)
