import { describe, expect, it } from 'vitest'
import { buildWorkCalendar, businessDaysBetween } from './businessDays'
import { extractIssueKeys, prTitleWellFormed, groupByIssueKey } from './linker'
import { normalizeSprintName } from '@/api/jira'
import { monteCarloForecast } from './monteCarlo'
import { buildLeaderboard, type DevRollup } from './developers'
import { TEST_PATH_RE } from '@/api/github'
import type { Developer } from '@/types'

describe('businessDaysBetween', () => {
  // 2026-06-01 is a Monday
  it('counts full weekdays', () => {
    expect(businessDaysBetween('2026-06-01T00:00:00Z', '2026-06-04T00:00:00Z')).toBeCloseTo(3)
  })

  it('skips weekends', () => {
    // Fri 00:00 → Tue 00:00 = Fri + Mon
    expect(businessDaysBetween('2026-06-05T00:00:00Z', '2026-06-09T00:00:00Z')).toBeCloseTo(2)
  })

  it('handles partial days', () => {
    expect(businessDaysBetween('2026-06-01T06:00:00Z', '2026-06-01T18:00:00Z')).toBeCloseTo(0.5)
  })

  it('returns 0 for inverted ranges', () => {
    expect(businessDaysBetween('2026-06-04T00:00:00Z', '2026-06-01T00:00:00Z')).toBe(0)
  })

  it('skips team holidays', () => {
    const cal = buildWorkCalendar({
      teamId: 't',
      holidays: [{ id: 'h', date: '2026-06-02', name: 'Holiday' }],
      timeOff: [],
    })
    expect(businessDaysBetween('2026-06-01T00:00:00Z', '2026-06-04T00:00:00Z', cal)).toBeCloseTo(2)
  })

  it('skips developer time off only for that developer', () => {
    const cal = buildWorkCalendar({
      teamId: 't',
      holidays: [],
      timeOff: [{ id: 'o', developerId: 'dev1', start: '2026-06-02', end: '2026-06-03' }],
    })
    expect(businessDaysBetween('2026-06-01T00:00:00Z', '2026-06-05T00:00:00Z', cal, 'dev1')).toBeCloseTo(2)
    expect(businessDaysBetween('2026-06-01T00:00:00Z', '2026-06-05T00:00:00Z', cal, 'dev2')).toBeCloseTo(4)
  })
})

describe('linker', () => {
  it('extracts issue keys from branch names', () => {
    expect(extractIssueKeys('feature/ABC-123-add-login')).toEqual(['ABC-123'])
    expect(extractIssueKeys('abc-123-lowercase')).toEqual(['ABC-123'])
    expect(extractIssueKeys('XY_Z9-77/and-ABC-1')).toEqual(['XY_Z9-77', 'ABC-1'])
    expect(extractIssueKeys('main')).toEqual([])
  })

  it('dedupes keys', () => {
    expect(extractIssueKeys('ABC-1 fixes ABC-1')).toEqual(['ABC-1'])
  })

  it('validates PR title format against project keys', () => {
    expect(prTitleWellFormed('ABC-123 Add login form', ['ABC'])).toBe(true)
    expect(prTitleWellFormed('ABC-123: Add login form', ['ABC'])).toBe(true)
    expect(prTitleWellFormed('Add login form (ABC-123)', ['ABC'])).toBe(false)
    expect(prTitleWellFormed('XYZ-9 Wrong project', ['ABC'])).toBe(false)
  })
})

describe('groupByIssueKey', () => {
  it('groups items by their issue keys', () => {
    const items = [
      { id: 1, issueKeys: ['ABC-1', 'ABC-2'] },
      { id: 2, issueKeys: ['ABC-2'] },
      { id: 3, issueKeys: ['ABC-3'] },
    ]
    const map = groupByIssueKey(items)
    expect(map.get('ABC-1')?.map((i) => i.id)).toEqual([1])
    expect(map.get('ABC-2')?.map((i) => i.id)).toEqual([1, 2])
    expect(map.get('ABC-3')?.map((i) => i.id)).toEqual([3])
  })

  it('returns empty map for empty input', () => {
    expect(groupByIssueKey([]).size).toBe(0)
  })

  it('handles items with no issue keys', () => {
    const items = [{ id: 1, issueKeys: [] as string[] }]
    expect(groupByIssueKey(items).size).toBe(0)
  })
})

describe('normalizeSprintName', () => {
  it('extracts the year-sprint pattern', () => {
    expect(normalizeSprintName('ABC 2026-S01')).toBe('2026-S01')
    expect(normalizeSprintName('Payments Sprint 2026-s3')).toBe('2026-S03')
    expect(normalizeSprintName('2026 S12 hardening')).toBe('2026-S12')
    expect(normalizeSprintName('Sprint 42')).toBeNull()
  })
})

describe('monteCarloForecast', () => {
  it('is deterministic and ordered p10 <= p50 <= p90', () => {
    const a = monteCarloForecast([20, 25, 30, 18, 27], 3)
    const b = monteCarloForecast([20, 25, 30, 18, 27], 3)
    expect(a).toEqual(b)
    for (const point of a) {
      expect(point.p10).toBeLessThanOrEqual(point.p50)
      expect(point.p50).toBeLessThanOrEqual(point.p90)
    }
  })

  it('returns empty without history', () => {
    expect(monteCarloForecast([], 3)).toEqual([])
  })

  it('collapses to the single historical value', () => {
    const f = monteCarloForecast([21], 2)
    expect(f[0].p10).toBe(21)
    expect(f[0].p90).toBe(21)
  })
})

describe('TEST_PATH_RE (PR size excludes tests)', () => {
  it.each([
    'src/foo.test.ts',
    'src/foo.spec.tsx',
    'tests/integration.py',
    'src/__tests__/foo.ts',
    'app/foo_test.go',
    'src/FooTests.cs',
    'cypress/e2e/login.cy.ts',
    'src/__snapshots__/x.snap',
  ])('matches %s', (path) => {
    expect(TEST_PATH_RE.test(path)).toBe(true)
  })

  it.each(['src/foo.ts', 'app/testimonials.tsx', 'lib/contest.go'])('does not match %s', (path) => {
    expect(TEST_PATH_RE.test(path)).toBe(false)
  })
})

describe('buildLeaderboard', () => {
  const dev = (id: string): Developer => ({ id, name: id, email: `${id}@x.com`, githubId: id })
  const rollup = (id: string, points: number, soloMerges: number): DevRollup => ({
    developer: dev(id),
    issues: [],
    subtasks: [],
    pointsDelivered: points,
    branches: [],
    prsAuthored: [],
    prsReviewed: [],
    reviewCommentCount: 0,
    soloMerges,
    ghostedReviews: 0,
  })

  it('ranks higher points first and penalizes solo merges', () => {
    const rows = buildLeaderboard([rollup('a', 30, 0), rollup('b', 10, 5), rollup('c', 20, 1)])
    expect(rows.map((r) => r.rollup.developer.id)).toEqual(['a', 'c', 'b'])
    expect(rows[0].rank).toBe(1)
    expect(rows[0].total).toBeGreaterThan(rows[2].total)
  })
})
