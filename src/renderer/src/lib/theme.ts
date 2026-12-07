import type { ThemeName } from '@shared/types'

export const THEMES: Array<{
  id: ThemeName
  label: string
  description: string
  preview: [string, string, string]
}> = [
  {
    id: 'light',
    label: 'Светлая',
    description: 'Рабочая по умолчанию',
    preview: ['#f8f9fb', '#ffffff', '#2563eb'],
  },
  {
    id: 'dark',
    label: 'Тёмная',
    description: 'Для слабого освещения',
    preview: ['#0b0f17', '#111827', '#3b82f6'],
  },
]

const STORAGE_KEY = 'timetrack-theme'
const isTheme = (value: unknown): value is ThemeName => value === 'dark' || value === 'light'

export const applyTheme = (theme: ThemeName): void => {
  const root = document.documentElement
  root.dataset.theme = theme
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme === 'light' ? 'light' : 'dark'
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // ignore storage failures
  }
}

export const storedTheme = (): ThemeName => {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (isTheme(value)) return value
    return value === 'newyear' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}
