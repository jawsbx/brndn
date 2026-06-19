import { describe, expect, it } from 'vitest'
import {
  teamMode,
  mergeSprints,
  sprintSelection,
  sprintRangeSelection,
  dateRangeSelection,
  snapshotId,
  type SprintOption,
} from './selection'
import type { JiraSprintInfo, Team } from '@/types'

const team = (boards: Array<{ type: 'scrum' | 'kanban' }>): Team => ({
  id: 't1',
  name: 'T',
  developers: [],
  repos: [],
  boards: boards.map((b, i) => ({
    boardId: i,
    boardName: `B${i}`,
    projectKey: 'P',
    type: b.type,
  })),
  createdAt: '',
  updatedAt: '',
})

describe('teamMode', () => {
  it('returns sprint for scrum-only teams', () => {
    expect(teamMode(team([{ type: 'scrum' }]))).toBe('sprint')
  })

  it('returns date-range for kanban-only teams', () => {
    expect(teamMode(team([{ type: 'kanban' }]))).toBe('date-range')
  })

  it('returns sprint-range for mixed teams', () => {
    expect(teamMode(team([{ type: 'scrum' }, { type: 'kanban' }]))).toBe('sprint-range')
  })

  it('returns null for teams with no boards', () => {
    expect(teamMode(team([]))).toBeNull()
  })
})

describe('mergeSprints', () => {
  const sprint = (id: number, name: string, start: string, end: string, state: 'active' | 'closed' | 'future' = 'closed'): JiraSprintInfo => ({
    id,
    boardId: 1,
    name,
    normalized: name.match(/(\d{4}-S\d{2})/)?.[1] ?? null,
    state,
    startDate: `${start}T09:00:00Z`,
    endDate: `${end}T17:00:00Z`,
  })

  it('merges sprints with the same normalized key', () => {
    const sprints = [
      sprint(1, '2026-S01', '2026-01-05', '2026-01-16'),
      sprint(2, '2026-S01', '2026-01-06', '2026-01-17'),
    ]
    const merged = mergeSprints(sprints)
    expect(merged).toHaveLength(1)
    expect(merged[0].key).toBe('2026-S01')
    expect(merged[0].sprintIds).toEqual([1, 2])
    expect(merged[0].startDate).toBe('2026-01-05T09:00:00Z')
    expect(merged[0].endDate).toBe('2026-01-17T17:00:00Z')
  })

  it('skips sprints without normalized name or dates', () => {
    const sprints: JiraSprintInfo[] = [
      { id: 1, boardId: 1, name: 'Ad hoc', normalized: null, state: 'closed', startDate: '2026-01-01T00:00:00Z', endDate: '2026-01-02T00:00:00Z' },
      { id: 2, boardId: 1, name: '2026-S01', normalized: '2026-S01', state: 'closed' },
    ]
    expect(mergeSprints(sprints)).toHaveLength(0)
  })

  it('sorts by key', () => {
    const sprints = [
      sprint(2, '2026-S02', '2026-01-19', '2026-01-30'),
      sprint(1, '2026-S01', '2026-01-05', '2026-01-16'),
    ]
    const merged = mergeSprints(sprints)
    expect(merged.map((m) => m.key)).toEqual(['2026-S01', '2026-S02'])
  })

  it('marks as active if any sub-sprint is active', () => {
    const sprints = [
      sprint(1, '2026-S01', '2026-01-05', '2026-01-16', 'closed'),
      sprint(2, '2026-S01', '2026-01-06', '2026-01-17', 'active'),
    ]
    expect(mergeSprints(sprints)[0].state).toBe('active')
  })

  it('marks as future only if all are future', () => {
    const sprints = [
      sprint(1, '2026-S03', '2026-02-02', '2026-02-13', 'future'),
      sprint(2, '2026-S03', '2026-02-03', '2026-02-14', 'future'),
    ]
    expect(mergeSprints(sprints)[0].state).toBe('future')
  })
})

describe('sprintSelection', () => {
  const t = team([{ type: 'scrum' }])
  const option: SprintOption = {
    key: '2026-S01',
    year: '2026',
    startDate: '2026-01-05T09:00:00Z',
    endDate: '2026-01-16T17:00:00Z',
    sprintIds: [1, 2],
    state: 'closed',
  }

  it('builds a sprint selection', () => {
    const sel = sprintSelection(t, option)
    expect(sel.teamId).toBe('t1')
    expect(sel.mode).toBe('sprint')
    expect(sel.rangeKey).toBe('sprint:2026-S01')
    expect(sel.label).toBe('2026-S01')
    expect(sel.sprintKeys).toEqual(['2026-S01'])
  })
})

describe('sprintRangeSelection', () => {
  const t = team([{ type: 'scrum' }, { type: 'kanban' }])
  const opts: SprintOption[] = [
    { key: '2026-S02', year: '2026', startDate: '2026-01-19T09:00:00Z', endDate: '2026-01-30T17:00:00Z', sprintIds: [3], state: 'closed' },
    { key: '2026-S01', year: '2026', startDate: '2026-01-05T09:00:00Z', endDate: '2026-01-16T17:00:00Z', sprintIds: [1], state: 'closed' },
  ]

  it('sorts options and builds range key', () => {
    const sel = sprintRangeSelection(t, opts)
    expect(sel.mode).toBe('sprint-range')
    expect(sel.rangeKey).toBe('sprints:2026-S01+2026-S02')
    expect(sel.label).toBe('2026-S01 → 2026-S02')
    expect(sel.startDate).toBe('2026-01-05T09:00:00Z')
    expect(sel.endDate).toBe('2026-01-30T17:00:00Z')
  })

  it('uses key as label for single sprint', () => {
    const sel = sprintRangeSelection(t, [opts[0]])
    expect(sel.label).toBe('2026-S02')
  })
})

describe('dateRangeSelection', () => {
  const t = team([{ type: 'kanban' }])

  it('builds a date-range selection with full-day boundaries', () => {
    const sel = dateRangeSelection(t, '2026-03-01', '2026-03-14')
    expect(sel.mode).toBe('date-range')
    expect(sel.rangeKey).toBe('dates:2026-03-01..2026-03-14')
    expect(sel.startDate).toBe('2026-03-01T00:00:00.000Z')
    expect(sel.endDate).toBe('2026-03-14T23:59:59.999Z')
    expect(sel.sprintKeys).toEqual([])
  })
})

describe('snapshotId', () => {
  it('concatenates teamId and rangeKey', () => {
    const sel = dateRangeSelection(team([]), '2026-03-01', '2026-03-14')
    expect(snapshotId(sel)).toBe('t1::dates:2026-03-01..2026-03-14')
  })
})
