import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Skill } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { MAX_PRACTICE_BONUS, PRACTICE_WINDOW_DAYS } from '@/lib/skill-practice'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export const skillColors = [
  '#64748B',
  '#3B82F6',
  '#8B5CF6',
  '#14B8A6',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#22C55E',
]

export const SkillDialog = ({
  open,
  onOpenChange,
  skill,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  skill: Skill | null
}): React.JSX.Element => {
  const createSkill = useAppStore((state) => state.createSkill)
  const updateSkill = useAppStore((state) => state.updateSkill)
  const removeSkill = useAppStore((state) => state.removeSkill)
  const [name, setName] = useState('')
  const [level, setLevel] = useState(20)
  const [target, setTarget] = useState(100)
  const [color, setColor] = useState(skillColors[0])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(skill?.name ?? '')
    setLevel(skill?.level ?? 20)
    setTarget(skill?.target ?? 100)
    setColor(skill?.color ?? skillColors[0])
    setBusy(false)
  }, [open, skill])

  const setCurrent = (value: number): void => {
    setLevel(value)
    if (value > target) setTarget(value)
  }

  const setGoal = (value: number): void => {
    setTarget(Math.max(level, value))
  }

  const save = async (): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    const payload = { name: name.trim(), level, target: Math.max(level, target), color }
    const saved = skill
      ? await updateSkill({ id: skill.id, ...payload })
      : await createSkill(payload)
    setBusy(false)
    if (saved) onOpenChange(false)
  }

  const remove = async (): Promise<void> => {
    if (!skill || busy) return
    if (!window.confirm(`Удалить навык «${skill.name}»?`)) return
    setBusy(true)
    await removeSkill(skill.id)
    setBusy(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{skill ? 'Изменить навык' : 'Новый навык'}</DialogTitle>
          <DialogDescription>
            Текущий уровень формирует многогранник, цель показывает, куда вы движетесь.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Название</label>
            <Input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) void save()
              }}
              placeholder="Например, «Проектирование»"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Текущий уровень</label>
              <span className="tabular text-xs font-semibold">{level}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={level}
              onChange={(event) => setCurrent(Number(event.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[hsl(var(--primary))]"
              aria-label="Текущий уровень навыка"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Целевой уровень</label>
              <span className="tabular text-xs font-semibold">{target}%</span>
            </div>
            <input
              type="range"
              min={level}
              max={100}
              step={1}
              value={target}
              onChange={(event) => setGoal(Number(event.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[hsl(var(--primary))]"
              aria-label="Целевой уровень навыка"
            />
          </div>

          <p className="rounded-md border border-border bg-surface/60 px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
            Практика из связанных привычек добавляется автоматически: до +
            {MAX_PRACTICE_BONUS}% за {PRACTICE_WINDOW_DAYS} дней.
          </p>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Цвет</label>
            <div className="flex flex-wrap gap-2">
              {skillColors.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Цвет ${value}`}
                  aria-pressed={color === value}
                  onClick={() => setColor(value)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-md border-2 transition-transform hover:scale-105',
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
            {skill && (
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
              {skill ? 'Сохранить' : 'Добавить'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
