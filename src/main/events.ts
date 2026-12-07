type Listener = () => void

const timerListeners = new Set<Listener>()
const pomodoroListeners = new Set<Listener>()

const emit = (listeners: Set<Listener>): void => {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      // A listener must never break timer operations.
    }
  }
}

export const onTimerChanged = (listener: Listener): (() => void) => {
  timerListeners.add(listener)
  return () => timerListeners.delete(listener)
}

export const emitTimerChanged = (): void => emit(timerListeners)

export const onPomodoroChanged = (listener: Listener): (() => void) => {
  pomodoroListeners.add(listener)
  return () => pomodoroListeners.delete(listener)
}

export const emitPomodoroChanged = (): void => emit(pomodoroListeners)
