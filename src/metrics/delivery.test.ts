import { describe, expect, it } from 'vitest'
import { sprintDelivery, jiraHygiene, codeHygiene } from './delivery'
import type { EnrichedData, EnrichedIssue, EnrichedPr } from './enrich'
import type { Developer, Team } from '@/types'

function makeDev(id: string): Developer {
  return { id, name: id, email: `${id}@x.com`, githubId: id }
}

const baseTeam: Team = {
  id: 't',
  name: 'T',
  developers: [makeDev('a'), makeDev('b')],
  repos: ['org/repo'],
  boards: [{ boardId: 1, boardName: 'B', projectKey: 'P', type: 'scrum' }],
  createdAt: '',
  updatedAt: '',
}

function makeIssue(overrides: Partial<EnrichedIssue> = {}): EnrichedIssue {
  return {
    key: 'P-1',
    projectKey: 'P',
    summary: 'Test',
    type: 'Story',
    isSubtask: false,
    status: 'Done',
    statusCategory: 'done',
    points: 5,
    created: '2026-01-05T00:00:00Z',
    subtaskKeys: [],
    sprintIds: [1],
    sdlc: false,
    statusHistory: [],
    carriedOver: false,
    addedLate: false,
    unassignedAtStart: false,
    sprintChanges: [],
    assigneeChanges: [],
    developer: undefined,
    subtasks: [],
    subtaskOwners: [],
    branches: [],
    prs: [],
    callouts: [],
    ...overrides,
  }
}

function makePr(overrides: Partial<EnrichedPr> = {}): EnrichedPr {
  return {
    repo: 'org/repo',
    number: 1,
    title: 'P-1 Fix thing',
    url: 'https://github.com/org/repo/pull/1',
    author: 'a',
    state: 'merged',
    createdAt: '2026-01-06T00:00:00Z',
    baseRef: 'main',
    headRef: 'feature/P-1',
    additions: 100,
    deletions: 20,
    codeAdditions: 80,
    codeDeletions: 15,
    requestedReviewers: ['b'],
    reviews: [{ author: 'b', state: 'APPROVED', submittedAt: '2026-01-07T00:00:00Z' }],
    reviewComments: { b: 3 },
    issueKeys: ['P-1'],
    commitCount: 3,
    codeSize: 95,
    largePr: false,
    titleOk: true,
    soloMerge: false,
    ghostedReviewers: [],
    reviewers: ['b'],
    timeToFirstReviewDays: 1,
    timeToMergeDays: 2,
    timeToSubmitDays: 0.5,
    mergeAttempts: 1,
    mergedAt: '2026-01-08T00:00:00Z',
    firstReviewAt: '2026-01-07T00:00:00Z',
    firstCommitAt: '2026-01-05T12:00:00Z',
    ...overrides,
  }
}

function makeData(issues: EnrichedIssue[], prs: EnrichedPr[], subtasks: EnrichedIssue[] = []): EnrichedData {
  const subtasksByParent = new Map<string, EnrichedIssue[]>()
  for (const s of subtasks) {
    if (!s.parentKey) continue
    const list = subtasksByParent.get(s.parentKey) ?? []
    list.push(s)
    subtasksByParent.set(s.parentKey, list)
  }
  return {
    snapshot: {
      id: 't::sprint:2026-S01',
      teamId: 't',
      mode: 'sprint',
      rangeKey: 'sprint:2026-S01',
      label: '2026-S01',
      startDate: '2026-01-05T00:00:00Z',
      endDate: '2026-01-16T00:00:00Z',
      fetchedAt: '2026-01-16T00:00:00Z',
      projectKeys: ['P'],
      sprints: [],
      issues: [],
      subtasks: [],
      branches: [],
      prs: [],
    },
    team: baseTeam,
    cal: { holidays: new Set(), timeOff: new Map() },
    issues,
    subtasksByParent,
    prs,
    branches: [],
    devByEmail: new Map(),
    devByGithub: new Map(),
  }
}

describe('sprintDelivery', () => {
  it('computes basic sprint delivery metrics', () => {
    const issues = [
      makeIssue({ key: 'P-1', points: 5, statusCategory: 'done' }),
      makeIssue({ key: 'P-2', points: 3, statusCategory: 'done' }),
      makeIssue({ key: 'P-3', points: 8, statusCategory: 'indeterminate', addedLate: true }),
    ]
    const data = makeData(issues, [])
    const m = sprintDelivery(data)

    expect(m.committedPoints).toBe(8) // P-1(5) + P-2(3), P-3 is addedLate
    expect(m.deliveredPoints).toBe(8) // P-1(5) + P-2(3)
    expect(m.commitmentAccuracy).toBe(1) // 8/8
    expect(m.sprintCompletion).toBeCloseTo(2 / 3)
    expect(m.issueCount).toBe(3)
    expect(m.completedCount).toBe(2)
  })

  it('computes scope creep', () => {
    const issues = [
      makeIssue({ key: 'P-1', points: 10 }),
      makeIssue({ key: 'P-2', points: 5, addedLate: true }),
    ]
    const m = sprintDelivery(makeData(issues, []))
    expect(m.scopeCreep).toBeCloseTo(0.5) // 5/10
  })

  it('computes carry-over rate', () => {
    const issues = [
      makeIssue({ key: 'P-1', carriedOver: true }),
      makeIssue({ key: 'P-2' }),
      makeIssue({ key: 'P-3' }),
    ]
    const m = sprintDelivery(makeData(issues, []))
    expect(m.carryOverRate).toBeCloseTo(1 / 3)
  })

  it('returns undefined rates for empty issues', () => {
    const m = sprintDelivery(makeData([], []))
    expect(m.commitmentAccuracy).toBeUndefined()
    expect(m.sprintCompletion).toBeUndefined()
    expect(m.scopeCreep).toBeUndefined()
    expect(m.carryOverRate).toBeUndefined()
  })

  it('computes average cycle times from subtasks', () => {
    const sub1 = makeIssue({ key: 'P-10', parentKey: 'P-1', isSubtask: true, cycleTimeDays: 2 })
    const sub2 = makeIssue({ key: 'P-11', parentKey: 'P-1', isSubtask: true, cycleTimeDays: 4 })
    const issues = [makeIssue({ key: 'P-1', cycleTimeDays: 5 })]
    const m = sprintDelivery(makeData(issues, [], [sub1, sub2]))
    expect(m.avgIssueCycleDays).toBe(5)
    expect(m.avgSubtaskCycleDays).toBe(3)
  })
})

describe('jiraHygiene', () => {
  it('detects unassigned issues and subtasks', () => {
    const sub = makeIssue({ key: 'P-10', parentKey: 'P-1', isSubtask: true, assigneeEmail: undefined })
    const issues = [
      makeIssue({ key: 'P-1', unassignedAtStart: true }),
      makeIssue({ key: 'P-2', unassignedAtStart: false }),
    ]
    const m = jiraHygiene(makeData(issues, [], [sub]))
    expect(m.unassignedIssueCount).toBe(1)
    expect(m.unassignedIssueRate).toBe(0.5)
    expect(m.unassignedSubtaskCount).toBe(1)
    expect(m.unassignedSubtaskRate).toBe(1)
  })

  it('detects unestimated stories', () => {
    const issues = [
      makeIssue({ key: 'P-1', points: 5 }),
      makeIssue({ key: 'P-2', points: undefined }),
    ]
    const m = jiraHygiene(makeData(issues, []))
    expect(m.unestimatedCount).toBe(1)
    expect(m.unestimatedRate).toBe(0.5)
  })

  it('detects SDLC issues missing PRs', () => {
    const issues = [
      makeIssue({ key: 'P-1', sdlc: true, prs: [] }),
      makeIssue({ key: 'P-2', sdlc: true, prs: [makePr()] }),
      makeIssue({ key: 'P-3', sdlc: false, prs: [] }),
    ]
    const m = jiraHygiene(makeData(issues, []))
    expect(m.sdlcMissingPrs).toBe(1)
    expect(m.sdlcTotal).toBe(2)
  })

  it('detects skipped workflow', () => {
    const issues = [
      makeIssue({ key: 'P-1', statusCategory: 'done', startedAt: undefined }),
      makeIssue({ key: 'P-2', statusCategory: 'done', startedAt: '2026-01-06T00:00:00Z' }),
    ]
    const m = jiraHygiene(makeData(issues, []))
    expect(m.skippedWorkflowCount).toBe(1)
  })
})

describe('codeHygiene', () => {
  it('computes basic PR metrics', () => {
    const prs = [
      makePr({ number: 1, state: 'merged', soloMerge: false, titleOk: true }),
      makePr({ number: 2, state: 'merged', soloMerge: true, titleOk: false }),
      makePr({ number: 3, state: 'open', titleOk: true }),
    ]
    const m = codeHygiene(makeData([], prs))
    expect(m.prCount).toBe(3)
    expect(m.mergedCount).toBe(2)
    expect(m.mergeRate).toBeCloseTo(2 / 3)
    expect(m.titleFormatRate).toBeCloseTo(2 / 3)
    expect(m.soloMergeRate).toBe(0.5)
  })

  it('computes review participation', () => {
    const prs = [
      makePr({ reviewers: ['a'] }),
      makePr({ reviewers: ['b'] }),
    ]
    const data = makeData([], prs)
    const m = codeHygiene(data)
    expect(m.reviewParticipation).toBe(1) // 2 reviewers / 2 team members
  })

  it('counts large PRs and ghosted reviews', () => {
    const prs = [
      makePr({ largePr: true, ghostedReviewers: ['c', 'd'] }),
      makePr({ largePr: false, ghostedReviewers: [] }),
    ]
    const m = codeHygiene(makeData([], prs))
    expect(m.largePrCount).toBe(1)
    expect(m.ghostedReviewCount).toBe(2)
  })

  it('returns undefined rates for no PRs', () => {
    const m = codeHygiene(makeData([], []))
    expect(m.prCount).toBe(0)
    expect(m.titleFormatRate).toBeUndefined()
    expect(m.mergeRate).toBeUndefined()
    expect(m.reviewParticipation).toBe(0)
  })
})
