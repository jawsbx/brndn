import { describe, expect, it } from 'vitest'
import { issueCycleDays, buildEnriched, LONG_OPEN_DAYS } from './enrich'
import type {
  JiraIssue,
  PullRequestInfo,
  Snapshot,
  Team,
  BranchInfo,
} from '@/types'

function baseIssue(overrides: Partial<JiraIssue> = {}): JiraIssue {
  return {
    key: 'P-1',
    projectKey: 'P',
    summary: 'Test issue',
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
    ...overrides,
  }
}

function basePr(overrides: Partial<PullRequestInfo> = {}): PullRequestInfo {
  return {
    repo: 'org/repo',
    number: 1,
    title: 'PAY-1 Fix thing',
    url: 'https://github.com/org/repo/pull/1',
    author: 'alice',
    state: 'merged',
    createdAt: '2026-01-07T00:00:00Z',
    mergedAt: '2026-01-09T00:00:00Z',
    baseRef: 'main',
    headRef: 'feature/P-1-fix',
    additions: 100,
    deletions: 20,
    codeAdditions: 80,
    codeDeletions: 15,
    requestedReviewers: ['bob'],
    reviews: [{ author: 'bob', state: 'APPROVED', submittedAt: '2026-01-08T00:00:00Z' }],
    reviewComments: { bob: 2 },
    issueKeys: ['P-1'],
    firstReviewAt: '2026-01-08T00:00:00Z',
    firstCommitAt: '2026-01-06T12:00:00Z',
    commitCount: 4,
    ...overrides,
  }
}

const baseTeam: Team = {
  id: 't',
  name: 'T',
  developers: [
    { id: 'dev-a', name: 'Alice', email: 'alice@x.com', githubId: 'alice' },
    { id: 'dev-b', name: 'Bob', email: 'bob@x.com', githubId: 'bob' },
  ],
  repos: ['org/repo'],
  boards: [{ boardId: 1, boardName: 'B', projectKey: 'P', type: 'scrum' }],
  createdAt: '',
  updatedAt: '',
}

function makeSnapshot(
  issues: JiraIssue[],
  subtasks: JiraIssue[] = [],
  prs: PullRequestInfo[] = [],
  branches: BranchInfo[] = [],
  overrides: Partial<Snapshot> = {},
): Snapshot {
  return {
    id: 't::sprint:2026-S01',
    teamId: 't',
    mode: 'sprint',
    rangeKey: 'sprint:2026-S01',
    label: '2026-S01',
    startDate: '2026-01-05T00:00:00Z',
    endDate: '2026-01-16T00:00:00Z',
    fetchedAt: '2026-01-16T00:00:00Z',
    projectKeys: ['PAY'],
    sprints: [],
    issues,
    subtasks,
    branches,
    prs,
    ...overrides,
  }
}

describe('issueCycleDays', () => {
  it('returns business days between start and completion', () => {
    const issue = baseIssue({
      startedAt: '2026-06-01T00:00:00Z', // Monday
      completedAt: '2026-06-04T00:00:00Z', // Thursday
    })
    expect(issueCycleDays(issue)).toBeCloseTo(3)
  })

  it('returns undefined when start or completion is missing', () => {
    expect(issueCycleDays(baseIssue({ startedAt: undefined }))).toBeUndefined()
    expect(issueCycleDays(baseIssue({ completedAt: undefined }))).toBeUndefined()
    expect(issueCycleDays(baseIssue({ startedAt: undefined, completedAt: undefined }))).toBeUndefined()
  })
})

describe('buildEnriched', () => {
  it('enriches PRs with computed fields', () => {
    const pr = basePr()
    const snap = makeSnapshot([baseIssue()], [], [pr])
    const data = buildEnriched(snap, baseTeam)

    expect(data.prs).toHaveLength(1)
    const epr = data.prs[0]
    expect(epr.codeSize).toBe(95) // 80+15
    expect(epr.largePr).toBe(false) // 95 < 400
    expect(epr.titleOk).toBe(true) // "P-1 Fix thing"
    expect(epr.soloMerge).toBe(false) // bob reviewed
    expect(epr.reviewers).toEqual(['bob'])
    expect(epr.timeToFirstReviewDays).toBeGreaterThan(0)
    expect(epr.timeToMergeDays).toBeGreaterThan(0)
    expect(epr.mergeAttempts).toBe(1)
  })

  it('marks solo merges', () => {
    const pr = basePr({
      reviews: [],
      requestedReviewers: [],
      firstReviewAt: undefined,
    })
    const snap = makeSnapshot([baseIssue()], [], [pr])
    const data = buildEnriched(snap, baseTeam)
    expect(data.prs[0].soloMerge).toBe(true)
  })

  it('detects ghosted reviewers on merged PRs', () => {
    const pr = basePr({
      requestedReviewers: ['bob', 'charlie'],
      reviews: [{ author: 'bob', state: 'APPROVED', submittedAt: '2026-01-08T00:00:00Z' }],
    })
    const snap = makeSnapshot([baseIssue()], [], [pr])
    const data = buildEnriched(snap, baseTeam)
    expect(data.prs[0].ghostedReviewers).toEqual(['charlie'])
  })

  it('links PRs to issues via issue keys', () => {
    const issue = baseIssue({ key: 'P-1' })
    const pr = basePr({ issueKeys: ['P-1'] })
    const snap = makeSnapshot([issue], [], [pr])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].prs).toHaveLength(1)
    expect(data.issues[0].prs[0].number).toBe(pr.number)
  })

  it('links branches to issues', () => {
    const issue = baseIssue({ key: 'P-1' })
    const branch: BranchInfo = { repo: 'org/repo', name: 'feature/P-1-fix', issueKeys: ['P-1'] }
    const snap = makeSnapshot([issue], [], [], [branch])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].branches).toHaveLength(1)
  })

  it('maps developers by email and github id', () => {
    const snap = makeSnapshot([baseIssue({ assigneeEmail: 'alice@x.com' })], [], [])
    const data = buildEnriched(snap, baseTeam)
    expect(data.devByEmail.get('alice@x.com')?.name).toBe('Alice')
    expect(data.devByGithub.get('alice')?.name).toBe('Alice')
    expect(data.issues[0].developer?.name).toBe('Alice')
  })

  it('links subtask PRs to parent issues', () => {
    const sub = baseIssue({ key: 'P-10', parentKey: 'P-1', isSubtask: true })
    const parent = baseIssue({ key: 'P-1', subtaskKeys: ['P-10'] })
    const subPr = basePr({ number: 2, issueKeys: ['P-10'], title: 'P-10 Sub fix' })
    const snap = makeSnapshot([parent], [sub], [subPr])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].prs).toHaveLength(1)
    expect(data.issues[0].prs[0].number).toBe(2)
  })
})

describe('computeCallouts (via buildEnriched)', () => {
  it('flags large-pr', () => {
    const pr = basePr({ codeAdditions: 500, codeDeletions: 100 })
    const snap = makeSnapshot([baseIssue()], [], [pr])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).toContain('large-pr')
  })

  it('flags no-prs-sdlc', () => {
    const issue = baseIssue({ sdlc: true })
    const snap = makeSnapshot([issue])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).toContain('no-prs-sdlc')
  })

  it('does not flag no-prs-sdlc when issue has PRs', () => {
    const issue = baseIssue({ sdlc: true })
    const pr = basePr()
    const snap = makeSnapshot([issue], [], [pr])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).not.toContain('no-prs-sdlc')
  })

  it('flags carried-over in sprint mode', () => {
    const issue = baseIssue({ carriedOver: true })
    const snap = makeSnapshot([issue])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).toContain('carried-over')
  })

  it('does not flag carried-over in date-range mode', () => {
    const issue = baseIssue({ carriedOver: true })
    const snap = makeSnapshot([issue], [], [], [], { mode: 'date-range' })
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).not.toContain('carried-over')
  })

  it('flags added-late in sprint mode', () => {
    const issue = baseIssue({ addedLate: true })
    const snap = makeSnapshot([issue])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).toContain('added-late')
  })

  it('flags long-open for incomplete issues open longer than threshold', () => {
    const longAgo = new Date(
      new Date('2026-01-16T00:00:00Z').getTime() - (LONG_OPEN_DAYS + 5) * 86_400_000,
    ).toISOString()
    const issue = baseIssue({
      statusCategory: 'indeterminate',
      startedAt: longAgo,
      completedAt: undefined,
    })
    const snap = makeSnapshot([issue])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).toContain('long-open')
  })

  it('does not flag long-open for completed issues', () => {
    const longAgo = new Date(
      new Date('2026-01-16T00:00:00Z').getTime() - (LONG_OPEN_DAYS + 5) * 86_400_000,
    ).toISOString()
    const issue = baseIssue({
      statusCategory: 'done',
      startedAt: longAgo,
      completedAt: '2026-01-15T00:00:00Z',
    })
    const snap = makeSnapshot([issue])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).not.toContain('long-open')
  })

  it('flags unassigned-subtasks', () => {
    const sub = baseIssue({
      key: 'P-10',
      parentKey: 'P-1',
      isSubtask: true,
      assigneeEmail: undefined,
    })
    const parent = baseIssue({ key: 'P-1', subtaskKeys: ['P-10'] })
    const snap = makeSnapshot([parent], [sub])
    const data = buildEnriched(snap, baseTeam)
    expect(data.issues[0].callouts).toContain('unassigned-subtasks')
  })
})
