import { db } from './db'
import type {
  Developer,
  JiraIssue,
  JiraSprintInfo,
  PullRequestInfo,
  Snapshot,
  StatusChange,
  Team,
} from '@/types'

/**
 * Seeds a deterministic sample team with three cached sprint snapshots so the
 * whole app can be explored offline, with zero API credentials.
 */

const TEAM_ID = 'demo-team'
const PROJECT = 'PAY'
const REPOS = ['acme/pay-checkout-web', 'acme/pay-ledger-service']

const DEVS: Developer[] = [
  { id: 'demo-ada', name: 'Ada Banks', email: 'ada@acme.dev', githubId: 'ada-banks' },
  { id: 'demo-raj', name: 'Raj Patel', email: 'raj@acme.dev', githubId: 'rajp-dev' },
  { id: 'demo-mei', name: 'Mei Chen', email: 'mei@acme.dev', githubId: 'meichen-io' },
  { id: 'demo-sam', name: 'Sam Ortiz', email: 'sam@acme.dev', githubId: 'sortiz-codes' },
  { id: 'demo-eve', name: 'Eve Novak', email: 'eve@acme.dev', githubId: 'enovak' },
]

const SPRINTS: Array<{ key: string; start: string; end: string }> = [
  { key: '2026-S01', start: '2026-01-05', end: '2026-01-16' },
  { key: '2026-S02', start: '2026-01-19', end: '2026-01-30' },
  { key: '2026-S03', start: '2026-02-02', end: '2026-02-13' },
]

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SUMMARIES = [
  'Tokenize stored payment methods',
  'Refund flow for partial captures',
  'Migrate ledger writes to outbox pattern',
  'Checkout address autocomplete',
  '3DS challenge fallback handling',
  'Reconciliation report export',
  'Idempotency keys for retries',
  'Webhook signature rotation',
  'Currency rounding edge cases',
  'Settlement batch retries',
  'Dispute evidence uploader',
  'Apple Pay merchant validation',
]

export async function seedDemoData(): Promise<string> {
  const now = new Date().toISOString()
  const team: Team = {
    id: TEAM_ID,
    name: 'Payments Platform (Demo)',
    developers: DEVS,
    repos: REPOS,
    boards: [
      { boardId: 9001, boardName: 'PAY Scrum Board', projectKey: PROJECT, type: 'scrum' },
      { boardId: 9002, boardName: 'PAY Platform Board', projectKey: PROJECT, type: 'scrum' },
    ],
    createdAt: now,
    updatedAt: now,
  }

  const sprints: JiraSprintInfo[] = SPRINTS.flatMap((s, i) =>
    [9001, 9002].map((boardId, j) => ({
      id: 100 + i * 2 + j,
      boardId,
      name: `${PROJECT} ${s.key}`,
      normalized: s.key,
      state: 'closed' as const,
      startDate: `${s.start}T09:00:00.000Z`,
      endDate: `${s.end}T17:00:00.000Z`,
      completeDate: `${s.end}T17:00:00.000Z`,
    })),
  )

  const snapshots = SPRINTS.map((s, i) => buildSprintSnapshot(team, s, i, sprints))

  await db.transaction('rw', [db.teams, db.calendars, db.snapshots, db.searchCache], async () => {
    await db.teams.put(team)
    await db.calendars.put({
      teamId: TEAM_ID,
      holidays: [{ id: 'demo-h1', date: '2026-01-19', name: 'MLK Day' }],
      timeOff: [
        { id: 'demo-o1', developerId: 'demo-mei', start: '2026-02-04', end: '2026-02-06', note: 'PTO' },
      ],
    })
    await db.snapshots.bulkPut(snapshots)
    // Pre-cache the sprint list so pickers work without Jira credentials
    await db.searchCache.put({
      key: `sprints:${TEAM_ID}:9001,9002`,
      fetchedAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(),
      value: sprints,
    })
  })
  return TEAM_ID
}

function buildSprintSnapshot(
  team: Team,
  sprint: { key: string; start: string; end: string },
  index: number,
  allSprints: JiraSprintInfo[],
): Snapshot {
  const rand = mulberry32(0xdeed + index)
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]
  const sprintIds = allSprints.filter((s) => s.normalized === sprint.key).map((s) => s.id)
  const startMs = new Date(`${sprint.start}T09:00:00.000Z`).getTime()
  const endMs = new Date(`${sprint.end}T17:00:00.000Z`).getTime()
  const at = (frac: number) => new Date(startMs + (endMs - startMs) * frac).toISOString()

  const issues: JiraIssue[] = []
  const subtasks: JiraIssue[] = []
  const prs: PullRequestInfo[] = []
  const branches: Snapshot['branches'] = []
  const issueCount = 9 + Math.floor(rand() * 3)

  for (let n = 0; n < issueCount; n++) {
    const num = 100 + index * 40 + n
    const key = `${PROJECT}-${num}`
    const dev = pick(team.developers)
    const points = pick([1, 2, 3, 3, 5, 5, 8])
    const done = rand() > 0.22
    const carriedOver = index > 0 && rand() < 0.18
    const addedLate = !carriedOver && rand() < 0.15
    const sdlc = rand() < 0.35
    const startFrac = rand() * 0.3
    const endFrac = 0.45 + rand() * 0.5
    const startedAt = at(startFrac)
    const completedAt = done ? at(endFrac) : undefined
    const summary = `${pick(SUMMARIES)} (${sprint.key})`

    const history: StatusChange[] = [
      { at: startedAt, from: 'To Do', to: 'In Progress', toCategory: 'indeterminate', by: dev.name },
      ...(done
        ? [{ at: completedAt!, from: 'In Review', to: 'Done', toCategory: 'done' as const, by: dev.name }]
        : []),
    ]

    const subCount = Math.floor(rand() * 4)
    const subKeys: string[] = []
    for (let s = 0; s < subCount; s++) {
      const subKey = `${PROJECT}-${num}${s + 1}0`
      subKeys.push(subKey)
      const subDev = rand() < 0.7 ? pick(team.developers) : undefined
      const subDone = done || rand() > 0.4
      const sStart = at(startFrac + 0.05 + s * 0.04)
      const sEnd = at(Math.min(endFrac, startFrac + 0.15 + s * 0.08))
      subtasks.push({
        key: subKey,
        projectKey: PROJECT,
        summary: `${pick(['Implement', 'Wire up', 'Test', 'Migrate', 'Refactor'])} ${summary.split(' (')[0].toLowerCase()} — part ${s + 1}`,
        type: 'Sub-task',
        isSubtask: true,
        status: subDone ? 'Done' : 'In Progress',
        statusCategory: subDone ? 'done' : 'indeterminate',
        assigneeEmail: subDev?.email,
        assigneeName: subDev?.name,
        created: at(startFrac),
        resolved: subDone ? sEnd : undefined,
        parentKey: key,
        subtaskKeys: [],
        sprintIds,
        sdlc: false,
        statusHistory: [
          { at: sStart, from: 'To Do', to: 'In Progress', toCategory: 'indeterminate', by: subDev?.name },
          ...(subDone
            ? [{ at: sEnd, from: 'In Progress', to: 'Done', toCategory: 'done' as const, by: subDev?.name }]
            : []),
        ],
        startedAt: sStart,
        completedAt: subDone ? sEnd : undefined,
        carriedOver: false,
        addedLate: false,
        unassignedAtStart: !subDev,
        sprintChanges: [],
        assigneeChanges: [],
      })
    }

    issues.push({
      key,
      projectKey: PROJECT,
      summary,
      type: pick(['Story', 'Story', 'Task', 'Bug']),
      isSubtask: false,
      status: done ? 'Done' : pick(['In Progress', 'In Review', 'To Do']),
      statusCategory: done ? 'done' : 'indeterminate',
      assigneeEmail: dev.email,
      assigneeName: dev.name,
      points,
      created: at(0),
      resolved: completedAt,
      subtaskKeys: subKeys,
      sprintIds,
      sdlc,
      statusHistory: history,
      startedAt,
      completedAt,
      carriedOver,
      addedLate,
      unassignedAtStart: rand() < 0.1,
      sprintChanges: [],
      assigneeChanges: [],
    })

    // Branches + PRs for most worked issues
    if (rand() < 0.85) {
      const repo = pick(REPOS)
      const slug = summary.split(' (')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)
      branches.push({ repo, name: `feature/${key}-${slug}`, issueKeys: [key] })

      const prCount = 1 + (rand() < 0.25 ? 1 : 0)
      for (let p = 0; p < prCount; p++) {
        const prNum = 400 + index * 120 + n * 3 + p
        const author = dev
        const openFrac = startFrac + 0.1 + p * 0.1
        const createdAtIso = at(openFrac)
        const merged = done || rand() > 0.3
        const reviewer = pick(team.developers.filter((d) => d.id !== author.id))
        const solo = merged && rand() < 0.12
        const ghosted = !solo && merged && rand() < 0.18
        const second = pick(team.developers.filter((d) => d.id !== author.id && d.id !== reviewer.id))
        const big = rand() < 0.2
        const add = big ? 320 + Math.floor(rand() * 500) : 40 + Math.floor(rand() * 220)
        const del = Math.floor(add * (0.2 + rand() * 0.5))
        const reviewAtIso = at(openFrac + 0.04 + rand() * 0.06)
        const mergedAtIso = at(Math.min(0.98, openFrac + 0.12 + rand() * 0.15))
        const badTitle = rand() < 0.15

        prs.push({
          repo,
          number: prNum,
          title: badTitle ? `fix: ${slug.replace(/-/g, ' ')}` : `${key} ${summary.split(' (')[0]}`,
          url: `https://github.com/${repo}/pull/${prNum}`,
          author: author.githubId,
          state: merged ? 'merged' : 'open',
          createdAt: createdAtIso,
          mergedAt: merged ? mergedAtIso : undefined,
          mergedBy: merged ? (solo ? author.githubId : reviewer.githubId) : undefined,
          baseRef: 'main',
          headRef: `feature/${key}-${slug}`,
          additions: add + 60,
          deletions: del + 20,
          codeAdditions: add,
          codeDeletions: del,
          requestedReviewers: solo ? [] : ghosted ? [reviewer.githubId, second.githubId] : [reviewer.githubId],
          reviews: solo
            ? []
            : [
                {
                  author: reviewer.githubId,
                  state: merged ? 'APPROVED' : 'COMMENTED',
                  submittedAt: reviewAtIso,
                },
              ],
          reviewComments: solo ? {} : { [reviewer.githubId]: 1 + Math.floor(rand() * 6) },
          issueKeys: [key],
          firstReviewAt: solo ? undefined : reviewAtIso,
          firstCommitAt: at(openFrac - 0.06),
          commitCount: 1 + Math.floor(rand() * 8),
        })
      }
    }
  }

  return {
    id: `${TEAM_ID}::sprint:${sprint.key}`,
    teamId: TEAM_ID,
    mode: 'sprint',
    rangeKey: `sprint:${sprint.key}`,
    label: sprint.key,
    startDate: `${sprint.start}T09:00:00.000Z`,
    endDate: `${sprint.end}T17:00:00.000Z`,
    fetchedAt: new Date().toISOString(),
    projectKeys: [PROJECT],
    sprints: allSprints.filter((s) => s.normalized === sprint.key),
    issues,
    subtasks,
    branches,
    prs,
  }
}
