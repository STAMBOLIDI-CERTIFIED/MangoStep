import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Habit } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { MAX_PRACTICE_BONUS, PRACTICE_WINDOW_DAYS } from '@/lib/skill-practice'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export const habitColors = [
  '#22C55E',
  '#3B82F6',
  '#8B5CF6',
  '#F59E0B',
  '#EF4444',
  '#14B8A6',
  '#EC4899',
  '#64748B',
]

export const HabitDialog = ({
  open,
  onOpenChange,
  habit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  habit: Habit | null
}): React.JSX.Element => {
  const createHabit = useAppStore((state) => state.createHabit)
  const updateHabit = useAppStore((state) => state.updateHabit)
  const removeHabit = useAppStore((state) => state.removeHabit)
  const skills = useAppStore((state) => state.skills)
  const [name, setName] = useState('')
  const [color, setColor] = useState(habitColors[0])
  const [target, setTarget] = useState('7')
  const [skillId, setSkillId] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(habit?.name ?? '')
    setColor(habit?.color ?? habitColors[0])
    setTarget(String(habit?.target_per_week ?? 7))
    setSkillId(habit?.skillId ?? '')
    setBusy(false)
  }, [open, habit])

  const save = async (): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    const payload = {
      name: name.trim(),
      color,
      targetPerWeek: Number(target),
      skillId: skillId || null,
    }
    const saved = habit
      ? await updateHabit({ id: habit.id, ...payload })
      : await createHabit(payload)
    setBusy(false)
    if (saved) onOpenChange(false)
  }

  const remove = async (): Promise<void> => {
    if (!habit || busy) return
    if (!window.confirm(`Удалить привычку «${habit.name}» и всю её историю?`)) return
    setBusy(true)
    await removeHabit(habit.id)
    setBusy(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{habit ? 'Изменить привычку' : 'Новая привычка'}</DialogTitle>
          <DialogDescription>
            Отмечайте выполнение по дням — прогресс и серии считаются автоматически.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Название</label>
            <Input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) void save()
              }}
              placeholder="Например, «Читать 20 минут»"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Цель на неделю</label>
            <NativeSelect value={target} onChange={(event) => setTarget(event.target.value)}>
              {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                <option key={days} value={days}>
                  {days} {days === 1 ? 'день' : days < 5 ? 'дня' : 'дней'} в неделю
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Связанный навык</label>
            <NativeSelect value={skillId} onChange={(event) => setSkillId(event.target.value)}>
              <option value="">Без навыка</option>
              {skills.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.name}
                </option>
              ))}
            </NativeSelect>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              {skills.length
                ? `Отметки привычки добавляют практику к навыку: до +${MAX_PRACTICE_BONUS}% за ${PRACTICE_WINDOW_DAYS} дней.`
                : 'Сначала добавьте навык в «Обзоре», чтобы связать привычку.'}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Цвет</label>
            <div className="flex flex-wrap gap-2">
              {habitColors.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Цвет ${value}`}
                  aria-pressed={color === value}
                  onClick={() => setColor(value)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105',
                    color === value ? 'border-foreground' : 'border-transparent',
                  )}
                  style={{ backgroundColor: value }}
                >
                  {color === value && <span className="size-2 rounded-full bg-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2">
          <div>
            {habit && (
              <Button
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                disabled={busy}
                onClick={() => void remove()}
              >
                <Trash2 />
                Удалить
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button disabled={!name.trim() || busy} onClick={() => void save()}>
              {habit ? 'Сохранить' : 'Создать'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
