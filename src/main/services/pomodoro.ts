import { Notification, shell } from 'electron'
import type {
  PomodoroConfig,
  PomodoroPhase,
  PomodoroStateView,
  StartPomodoroInput,
} from '@shared/types'
import { getSetting, setSetting } from '../db/repositories'
import { emitPomodoroChanged } from '../events'
import { log } from '../logger'
import { timerService } from './timer'

const DEFAULT_CONFIG: PomodoroConfig = {
  workMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
}

interface RuntimeState {
  active: boolean
  phase: PomodoroPhase
  cycle: number
  taskId: string | null
  startedAt: number | null
  phaseStartedAt: number | null
  phaseEndsAt: number | null
}

let config: PomodoroConfig = { ...DEFAULT_CONFIG }
let state: RuntimeState = {
  active: false,
  phase: 'idle',
  cycle: 0,
  taskId: null,
  startedAt: null,
  phaseStartedAt: null,
  phaseEndsAt: null,
}
let interval: NodeJS.Timeout | null = null

const clampInt = (value: unknown, min: number, max: number, fallback: number): number => {
  const number = typeof value === 'number' ? Math.round(value) : fallback
  return Math.max(min, Math.min(max, number))
}

const normalizeConfig = (input?: Partial<PomodoroConfig>): PomodoroConfig => {
  const merged = { ...config, ...input }
  return {
    workMinutes: clampInt(merged.workMinutes, 1, 180, DEFAULT_CONFIG.workMinutes),
    breakMinutes: clampInt(merged.breakMinutes, 1, 60, DEFAULT_CONFIG.breakMinutes),
    longBreakMinutes: clampInt(
      merged.longBreakMinutes,
      1,
      120,
      DEFAULT_CONFIG.longBreakMinutes,
    ),
    cyclesBeforeLongBreak: clampInt(
      merged.cyclesBeforeLongBreak,
      1,
      12,
      DEFAULT_CONFIG.cyclesBeforeLongBreak,
    ),
  }
}

const iso = (value: number | null): string | null =>
  value === null ? null : new Date(value).toISOString()

const notify = (title: string, body: string): void => {
  try {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show()
    }
    shell.beep()
  } catch (error) {
    log.warn('Could not show Pomodoro notification', error)
  }
}

const idleState = (): RuntimeState => ({
  active: false,
  phase: 'idle',
  cycle: 0,
  taskId: null,
  startedAt: null,
  phaseStartedAt: null,
  phaseEndsAt: null,
})

const emit = (): void => emitPomodoroChanged()

const end = (notifyUser: boolean): void => {
  state = idleState()
  emit()
  if (notifyUser) notify('Помодоро завершён', 'Хорошая работа. Пора сделать паузу.')
}

const advance = async (): Promise<void> => {
  if (!state.active) return
  const now = Date.now()

  if (state.phase === 'work') {
    const completed = state.cycle + 1
    const isLongBreak = completed % config.cyclesBeforeLongBreak === 0
    const nextPhase: PomodoroPhase = isLongBreak ? 'long_break' : 'short_break'
    const minutes = isLongBreak ? config.longBreakMinutes : config.breakMinutes

    await timerService.pause()
    state = {
      ...state,
      phase: nextPhase,
      cycle: completed,
      phaseStartedAt: now,
      phaseEndsAt: now + minutes * 60_000,
    }
    notify(
      isLongBreak ? 'Длинный перерыв' : 'Перерыв',
      `${minutes} мин отдыха. Таймер поставлен на паузу.`,
    )
    emit()
    return
  }

  const current = timerService.getCached()
  if (!current?.task_id || current.task_id !== state.taskId) {
    end(false)
    return
  }

  await timerService.resume()
  state = {
    ...state,
    phase: 'work',
    cycle: state.phase === 'long_break' ? 0 : state.cycle,
    phaseStartedAt: now,
    phaseEndsAt: now + config.workMinutes * 60_000,
  }
  notify('Фокус', `${config.workMinutes} мин работы. Уберите отвлекающие факторы.`)
  emit()
}

const tick = async (): Promise<void> => {
  if (!state.active) return

  const current = timerService.getCached()
  if (!current?.task_id || current.task_id !== state.taskId) {
    end(false)
    return
  }

  if (state.phaseEndsAt !== null && Date.now() >= state.phaseEndsAt) {
    await advance()
  }
}

export const pomodoroService = {
  init: async (): Promise<void> => {
    config = normalizeConfig(await getSetting<Partial<PomodoroConfig>>('pomodoro_config', {}))
    if (interval) clearInterval(interval)
    interval = setInterval(() => {
      void tick().catch((error) => log.warn('Pomodoro tick failed', error))
    }, 1_000)
  },

  shutdown: (): void => {
    if (interval) clearInterval(interval)
    interval = null
    state = idleState()
  },

  getView: (): PomodoroStateView => {
    const now = Date.now()
    const duration =
      state.phaseStartedAt !== null && state.phaseEndsAt !== null
        ? Math.max(0, Math.round((state.phaseEndsAt - state.phaseStartedAt) / 1000))
        : 0
    const remaining =
      state.active && state.phaseEndsAt !== null
        ? Math.max(0, Math.ceil((state.phaseEndsAt - now) / 1000))
        : 0
    const current = timerService.getCached()
    const sameTask = current?.task_id === state.taskId

    return {
      active: state.active,
      phase: state.phase,
      cycle: state.cycle,
      config: { ...config },
      task_id: state.taskId,
      task_title: sameTask ? (current?.task_title ?? null) : null,
      started_at: iso(state.startedAt),
      phase_started_at: iso(state.phaseStartedAt),
      phase_ends_at: iso(state.phaseEndsAt),
      phase_duration_seconds: duration,
      remaining_seconds: remaining,
    }
  },

  start: async (input: StartPomodoroInput): Promise<PomodoroStateView> => {
    const nextConfig = normalizeConfig(input.config)
    config = nextConfig
    await setSetting('pomodoro_config', config)

    const current = timerService.getCached()
    if (current?.task_id !== input.taskId) {
      if (current?.task_id) await timerService.stop()
      await timerService.start(input.taskId)
    } else if (!current.segment_started_at) {
      await timerService.resume()
    }

    const now = Date.now()
    state = {
      active: true,
      phase: 'work',
      cycle: 0,
      taskId: input.taskId,
      startedAt: now,
      phaseStartedAt: now,
      phaseEndsAt: now + config.workMinutes * 60_000,
    }
    const taskTitle = timerService.getCached()?.task_title ?? 'Задача'
    notify('Фокус начался', `${taskTitle}: ${config.workMinutes} мин без отвлечений.`)
    emit()
    return pomodoroService.getView()
  },

  stop: (): PomodoroStateView => {
    end(false)
    return pomodoroService.getView()
  },

  skip: async (): Promise<PomodoroStateView> => {
    if (state.active) await advance()
    return pomodoroService.getView()
  },
}
