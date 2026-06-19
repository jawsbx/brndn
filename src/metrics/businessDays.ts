import type { TeamCalendar } from '@/types'
import { DAY_MS } from '@/lib/utils'

function isWeekend(d: Date): boolean {
  const day = d.getUTCDay()
  return day === 0 || day === 6
}

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export interface WorkCalendar {
  /** Team-wide non-working dates (yyyy-MM-dd) */
  holidays: Set<string>
  /** Per-developer non-working dates (yyyy-MM-dd), keyed by developer id */
  timeOff: Map<string, Set<string>>
}

export function buildWorkCalendar(calendar: TeamCalendar | undefined): WorkCalendar {
  const holidays = new Set<string>(calendar?.holidays.map((h) => h.date) ?? [])
  const timeOff = new Map<string, Set<string>>()
  for (const entry of calendar?.timeOff ?? []) {
    const days = timeOff.get(entry.developerId) ?? new Set<string>()
    const end = new Date(`${entry.end}T00:00:00Z`)
    for (let d = new Date(`${entry.start}T00:00:00Z`); d <= end; d = new Date(d.getTime() + DAY_MS)) {
      days.add(dateKey(d))
    }
    timeOff.set(entry.developerId, days)
  }
  return { holidays, timeOff }
}

/**
 * Working time between two instants, in fractional business days.
 * Skips weekends, team holidays, and (when developerId given) that
 * developer's time off. Partial first/last days count fractionally.
 */
export function businessDaysBetween(
  fromIso: string,
  toIso: string,
  cal?: WorkCalendar,
  developerId?: string,
): number {
  const from = new Date(fromIso)
  const to = new Date(toIso)
  if (!(from < to)) return 0

  const off = developerId ? cal?.timeOff.get(developerId) : undefined
  const isWorkday = (d: Date) =>
    !isWeekend(d) && !cal?.holidays.has(dateKey(d)) && !off?.has(dateKey(d))

  let total = 0
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()))
  while (cursor.getTime() < to.getTime()) {
    if (isWorkday(cursor)) {
      const dayStart = cursor.getTime()
      const dayEnd = dayStart + DAY_MS
      const overlap = Math.min(to.getTime(), dayEnd) - Math.max(from.getTime(), dayStart)
      if (overlap > 0) total += overlap / DAY_MS
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return total
}
