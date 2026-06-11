import type { JiraSprintInfo, Selection, SelectionMode, Team } from '@/types'

/** A team's selection mode follows its board makeup. */
export function teamMode(team: Team): SelectionMode | null {
  const types = new Set(team.boards.map((b) => b.type))
  if (types.size === 0) return null
  if (!types.has('kanban')) return 'sprint'
  if (!types.has('scrum')) return 'date-range'
  return 'sprint-range'
}

/** Merged sprint option shown in pickers: one entry per normalized key. */
export interface SprintOption {
  key: string // "2026-S01"
  year: string
  startDate: string
  endDate: string
  sprintIds: number[]
  state: 'active' | 'closed' | 'future'
}

export function mergeSprints(sprints: JiraSprintInfo[]): SprintOption[] {
  const byKey = new Map<string, JiraSprintInfo[]>()
  for (const s of sprints) {
    if (!s.normalized || !s.startDate || !s.endDate) continue
    const list = byKey.get(s.normalized)
    if (list) list.push(s)
    else byKey.set(s.normalized, [s])
  }
  return [...byKey.entries()]
    .map(([key, group]) => ({
      key,
      year: key.slice(0, 4),
      startDate: group.map((s) => s.startDate!).sort()[0],
      endDate: group.map((s) => s.endDate!).sort().at(-1)!,
      sprintIds: group.map((s) => s.id),
      state: group.some((s) => s.state === 'active')
        ? ('active' as const)
        : group.every((s) => s.state === 'future')
          ? ('future' as const)
          : ('closed' as const),
    }))
    .sort((a, b) => a.key.localeCompare(b.key))
}

export function sprintSelection(team: Team, option: SprintOption): Selection {
  return {
    teamId: team.id,
    mode: 'sprint',
    rangeKey: `sprint:${option.key}`,
    label: option.key,
    startDate: option.startDate,
    endDate: option.endDate,
    sprintKeys: [option.key],
  }
}

export function sprintRangeSelection(team: Team, options: SprintOption[]): Selection {
  const sorted = [...options].sort((a, b) => a.key.localeCompare(b.key))
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  const label = sorted.length === 1 ? first.key : `${first.key} → ${last.key}`
  return {
    teamId: team.id,
    mode: 'sprint-range',
    rangeKey: `sprints:${sorted.map((o) => o.key).join('+')}`,
    label,
    startDate: sorted.map((o) => o.startDate).sort()[0],
    endDate: sorted.map((o) => o.endDate).sort().at(-1)!,
    sprintKeys: sorted.map((o) => o.key),
  }
}

export function dateRangeSelection(team: Team, startDate: string, endDate: string): Selection {
  return {
    teamId: team.id,
    mode: 'date-range',
    rangeKey: `dates:${startDate}..${endDate}`,
    label: `${startDate} → ${endDate}`,
    startDate: `${startDate}T00:00:00.000Z`,
    endDate: `${endDate}T23:59:59.999Z`,
    sprintKeys: [],
  }
}

export function snapshotId(selection: Selection): string {
  return `${selection.teamId}::${selection.rangeKey}`
}
