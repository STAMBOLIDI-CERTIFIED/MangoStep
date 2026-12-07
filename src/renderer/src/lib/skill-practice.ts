import type { Habit, Skill } from '@shared/types'
import { localDayKey, startOfToday } from '@/lib/utils'

export const PRACTICE_WINDOW_DAYS = 30
export const MAX_PRACTICE_BONUS = 10

export const skillPracticeBonus = (skillId: string, habits: Habit[]): number => {
  const from = startOfToday()
  from.setDate(from.getDate() - (PRACTICE_WINDOW_DAYS - 1))
  const fromKey = localDayKey(from)
  const todayKey = localDayKey(new Date())
  const marks = habits.reduce((sum, habit) => {
    if (habit.skillId !== skillId) return sum
    return (
      sum +
      habit.completed_days.filter((day) => day >= fromKey && day <= todayKey).length
    )
  }, 0)
  return Math.min(MAX_PRACTICE_BONUS, marks)
}

export const effectiveSkillLevel = (skill: Skill, habits: Habit[]): number =>
  Math.min(100, skill.level + skillPracticeBonus(skill.id, habits))
