import { useMemo, useState } from 'react'
import { Pencil, Plus, Radar as RadarIcon, Target } from 'lucide-react'
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import type { Skill } from '@shared/types'
import { useAppStore } from '@/stores/useAppStore'
import { skillPracticeBonus } from '@/lib/skill-practice'
import { plural } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SkillDialog } from '@/components/SkillDialog'

const RadarPlaceholder = ({ remaining }: { remaining: number }): React.JSX.Element => {
  const point = (radius: number, index: number): string => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 3
    return `${100 + radius * Math.cos(angle)},${100 + radius * Math.sin(angle)}`
  }
  const polygon = (radius: number): string =>
    Array.from({ length: 6 }, (_, index) => point(radius, index)).join(' ')

  return (
    <div className="relative flex h-[250px] items-center justify-center">
      <svg viewBox="0 0 200 200" className="absolute size-[230px] text-border" aria-hidden>
        {[34, 58, 82].map((radius) => (
          <polygon
            key={radius}
            points={polygon(radius)}
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        ))}
        {Array.from({ length: 6 }, (_, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI) / 3
          return (
            <line
              key={index}
              x1="100"
              y1="100"
              x2={100 + 82 * Math.cos(angle)}
              y2={100 + 82 * Math.sin(angle)}
              stroke="currentColor"
              strokeWidth="1"
            />
          )
        })}
      </svg>
      <div className="relative z-10 max-w-[180px] text-center">
        <RadarIcon className="mx-auto size-6 text-muted-foreground/45" />
        <p className="mt-2 text-[12px] font-medium">Многогранник пока пуст</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {remaining > 0
            ? `Добавьте ещё ${remaining} ${plural(remaining, 'навык', 'навыка', 'навыков')}`
            : 'Добавьте навыки, чтобы увидеть карту'}
        </p>
      </div>
    </div>
  )
}

export const SkillDevelopmentCard = (): React.JSX.Element => {
  const skills = useAppStore((state) => state.skills)
  const habits = useAppStore((state) => state.habits)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Skill | null>(null)

  const practice = useMemo(
    () => new Map(skills.map((skill) => [skill.id, skillPracticeBonus(skill.id, habits)])),
    [skills, habits],
  )
  const levelOf = (skill: Skill): number =>
    Math.min(100, skill.level + (practice.get(skill.id) ?? 0))

  const radarData = useMemo(
    () =>
      skills.map((skill) => ({
        skill: skill.name,
        value: Math.min(100, skill.level + (practice.get(skill.id) ?? 0)),
        target: skill.target,
      })),
    [skills, practice],
  )
  const average = skills.length
    ? Math.round(skills.reduce((sum, skill) => sum + levelOf(skill), 0) / skills.length)
    : 0
  const targetAverage = skills.length
    ? Math.round(skills.reduce((sum, skill) => sum + skill.target, 0) / skills.length)
    : 0
  const hasPractice = skills.some(
    (skill) => Math.min(100, skill.level + (practice.get(skill.id) ?? 0)) > skill.level,
  )

  const openCreate = (): void => {
    setEditing(null)
    setDialogOpen(true)
  }

  const openEdit = (skill: Skill): void => {
    setEditing(skill)
    setDialogOpen(true)
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold">Карта развития</h2>
            {skills.length > 0 && (
              <span
                className="rounded-md border border-border px-1.5 py-0.5 text-[10px] tabular text-muted-foreground"
                title={
                  hasPractice
                    ? 'Средний уровень включает практику связанных привычек за 30 дней'
                    : undefined
                }
              >
                {average}% / {targetAverage}%
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {skills.length
              ? `${skills.length} ${plural(skills.length, 'навык', 'навыка', 'навыков')} · ${hasPractice ? 'уровень с практикой и цель' : 'текущий уровень и цель'}`
              : 'Личные навыки, текущий уровень и траектория роста'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={openCreate}>
          <Plus />
          Навык
        </Button>
      </div>
      <div className="border-t border-dashed border-border" />

      <div className="grid gap-4 p-5 lg:grid-cols-[minmax(240px,0.9fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          {skills.length >= 3 ? (
            <>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="72%">
                    <PolarGrid stroke="hsl(var(--border))" />
                    <PolarAngleAxis
                      dataKey="skill"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 100]}
                      tick={false}
                      axisLine={false}
                      tickCount={5}
                    />
                    <Radar
                      dataKey="target"
                      stroke="hsl(var(--muted-foreground) / 0.5)"
                      fill="transparent"
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <Radar
                      dataKey="value"
                      stroke="hsl(var(--foreground))"
                      fill="hsl(var(--foreground))"
                      fillOpacity={0.14}
                      strokeWidth={1.5}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--foreground))',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 12,
                        color: 'hsl(var(--background))',
                      }}
                      labelStyle={{ color: 'hsl(var(--background) / 0.7)' }}
                      formatter={(value, name) => [
                        `${value}%`,
                        name === 'target' ? 'Цель' : 'Сейчас',
                      ]}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex items-center justify-center gap-4 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-foreground/30" />
                  Сейчас
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-px w-3 border-t border-dashed border-muted-foreground" />
                  Цель
                </span>
              </div>
            </>
          ) : (
            <RadarPlaceholder remaining={Math.max(0, 3 - skills.length)} />
          )}
        </div>

        <div className="min-w-0">
          {skills.length === 0 ? (
            <div className="flex h-full min-h-[220px] flex-col justify-center rounded-md border border-dashed border-border px-5 py-6">
              <Target className="size-5 text-muted-foreground/60" />
              <p className="mt-3 text-[13px] font-medium">Соберите личную карту навыков</p>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-muted-foreground">
                Добавьте от трёх до восьми навыков: многогранник покажет профиль, а полосы —
                текущий уровень и цель развития.
              </p>
              <Button className="mt-4 self-start" size="sm" onClick={openCreate}>
                <Plus />
                Добавить навык
              </Button>
            </div>
          ) : (
            <div className="max-h-[320px] space-y-3.5 overflow-y-auto pr-1">
              {skills.map((skill) => {
                const bonus = Math.min(practice.get(skill.id) ?? 0, 100 - skill.level)
                const level = skill.level + bonus
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => openEdit(skill)}
                    className="group w-full text-left"
                    title={`Изменить навык ${skill.name}${bonus > 0 ? `. Практика за 30 дней: +${bonus}%` : ''}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="size-2 shrink-0 rounded-sm"
                          style={{ backgroundColor: skill.color }}
                        />
                        <span className="truncate text-[12px] font-medium">{skill.name}</span>
                        <Pencil className="size-3 shrink-0 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground" />
                      </span>
                      <span className="shrink-0 tabular text-[11px] text-muted-foreground">
                        <span className="font-medium text-foreground">{level}%</span>
                        {bonus > 0 && (
                          <span
                            className="ml-1 text-[10px] text-success"
                            title={`Практика привычек за 30 дней: +${bonus}%`}
                          >
                            +{bonus}
                          </span>
                        )}
                        <span className="text-muted-foreground/60"> / {skill.target}%</span>
                      </span>
                    </div>
                    <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300"
                        style={{ width: `${skill.level}%`, backgroundColor: skill.color }}
                      />
                      {bonus > 0 && (
                        <div
                          className="absolute inset-y-0 rounded-full opacity-35"
                          style={{
                            left: `${skill.level}%`,
                            width: `${bonus}%`,
                            backgroundColor: skill.color,
                          }}
                        />
                      )}
                      <span
                        className="absolute top-0 h-full w-px bg-foreground/45"
                        style={{ left: `${Math.min(99, skill.target)}%` }}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <SkillDialog open={dialogOpen} onOpenChange={setDialogOpen} skill={editing} />
    </Card>
  )
}
