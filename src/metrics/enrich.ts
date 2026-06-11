import type {
  BranchInfo,
  Developer,
  JiraIssue,
  PullRequestInfo,
  Snapshot,
  Team,
  TeamCalendar,
} from '@/types'
import { PR_SIZE_LARGE } from '@/types'
import { buildWorkCalendar, businessDaysBetween, type WorkCalendar } from './businessDays'
import { groupByIssueKey, prTitleWellFormed } from './linker'
import { average } from '@/lib/utils'

export interface EnrichedPr extends PullRequestInfo {
  codeSize: number
  largePr: boolean
  titleOk: boolean
  /** merged with zero non-author reviews */
  soloMerge: boolean
  /** requested reviewers who never reviewed a merged PR */
  ghostedReviewers: string[]
  reviewers: string[]
  timeToFirstReviewDays?: number
  timeToMergeDays?: number
  /** first commit → PR opened */
  timeToSubmitDays?: number
  /** review rounds: 1 + changes-requested cycles before merge */
  mergeAttempts: number
}

export interface EnrichedIssue extends JiraIssue {
  developer?: Developer
  subtasks: EnrichedIssue[]
  subtaskOwners: Developer[]
  branches: BranchInfo[]
  prs: EnrichedPr[]
  cycleTimeDays?: number
  avgSubtaskCycleDays?: number
  timeToFirstPrDays?: number
  timeToFirstReviewDays?: number
  timeToMergeDays?: number
  callouts: IssueCallout[]
}

export type IssueCallout =
  | 'large-pr'
  | 'no-prs-sdlc'
  | 'carried-over'
  | 'added-late'
  | 'long-open'
  | 'unassigned-subtasks'

export const LONG_OPEN_DAYS = 21

export interface EnrichedData {
  snapshot: Snapshot
  team: Team
  cal: WorkCalendar
  issues: EnrichedIssue[]
  subtasksByParent: Map<string, EnrichedIssue[]>
  prs: EnrichedPr[]
  branches: BranchInfo[]
  devByEmail: Map<string, Developer>
  devByGithub: Map<string, Developer>
}

export function issueCycleDays(issue: JiraIssue, cal?: WorkCalendar, devId?: string): number | undefined {
  if (!issue.startedAt || !issue.completedAt) return undefined
  return businessDaysBetween(issue.startedAt, issue.completedAt, cal, devId)
}

function enrichPr(pr: PullRequestInfo, projectKeys: string[], cal: WorkCalendar): EnrichedPr {
  const codeSize = pr.codeAdditions + pr.codeDeletions
  const nonAuthorReviews = pr.reviews.filter((r) => r.author !== pr.author)
  const reviewers = [...new Set(nonAuthorReviews.map((r) => r.author))]
  const merged = pr.state === 'merged'
  const reviewed = new Set(pr.reviews.map((r) => r.author))
  const ghostedReviewers = merged
    ? pr.requestedReviewers.filter((login) => login !== pr.author && !reviewed.has(login))
    : []
  const changesRequested = nonAuthorReviews.filter((r) => r.state === 'CHANGES_REQUESTED').length
  return {
    ...pr,
    codeSize,
    largePr: codeSize > PR_SIZE_LARGE,
    titleOk: prTitleWellFormed(pr.title, projectKeys),
    soloMerge: merged && nonAuthorReviews.length === 0,
    ghostedReviewers,
    reviewers,
    timeToFirstReviewDays: pr.firstReviewAt
      ? businessDaysBetween(pr.createdAt, pr.firstReviewAt, cal)
      : undefined,
    timeToMergeDays: pr.mergedAt ? businessDaysBetween(pr.createdAt, pr.mergedAt, cal) : undefined,
    timeToSubmitDays:
      pr.firstCommitAt && pr.firstCommitAt < pr.createdAt
        ? businessDaysBetween(pr.firstCommitAt, pr.createdAt, cal)
        : undefined,
    mergeAttempts: merged ? 1 + changesRequested : 1 + changesRequested,
  }
}

export function buildEnriched(
  snapshot: Snapshot,
  team: Team,
  calendar?: TeamCalendar,
): EnrichedData {
  const cal = buildWorkCalendar(calendar)
  const devByEmail = new Map(team.developers.map((d) => [d.email.toLowerCase(), d]))
  const devByGithub = new Map(team.developers.map((d) => [d.githubId.toLowerCase(), d]))
  const devOf = (issue: JiraIssue) =>
    issue.assigneeEmail ? devByEmail.get(issue.assigneeEmail) : undefined

  const prs = snapshot.prs.map((pr) => enrichPr(pr, snapshot.projectKeys, cal))
  const prsByIssue = groupByIssueKey(prs)
  const branchesByIssue = groupByIssueKey(snapshot.branches)

  const subtaskBase = snapshot.subtasks.map((st): EnrichedIssue => {
    const developer = devOf(st)
    return {
      ...st,
      developer,
      subtasks: [],
      subtaskOwners: [],
      branches: branchesByIssue.get(st.key) ?? [],
      prs: prsByIssue.get(st.key) ?? [],
      cycleTimeDays: issueCycleDays(st, cal, developer?.id),
      callouts: [],
    }
  })
  const subtasksByParent = new Map<string, EnrichedIssue[]>()
  for (const st of subtaskBase) {
    if (!st.parentKey) continue
    const list = subtasksByParent.get(st.parentKey)
    if (list) list.push(st)
    else subtasksByParent.set(st.parentKey, [st])
  }

  const issues = snapshot.issues.map((issue): EnrichedIssue => {
    const developer = devOf(issue)
    const subtasks = subtasksByParent.get(issue.key) ?? []
    const subtaskKeySet = new Set(subtasks.map((s) => s.key))
    const ownPrs = prsByIssue.get(issue.key) ?? []
    const subPrs = prs.filter(
      (pr) => !ownPrs.includes(pr) && pr.issueKeys.some((k) => subtaskKeySet.has(k)),
    )
    const allPrs = [...ownPrs, ...subPrs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    const ownBranches = branchesByIssue.get(issue.key) ?? []
    const subBranches = snapshot.branches.filter(
      (br) => !ownBranches.includes(br) && br.issueKeys.some((k) => subtaskKeySet.has(k)),
    )

    const firstPr = allPrs[0]
    const firstReviewed = allPrs
      .filter((p) => p.firstReviewAt)
      .sort((a, b) => a.firstReviewAt!.localeCompare(b.firstReviewAt!))[0]
    const mergedPrs = allPrs.filter((p) => p.mergedAt)
    const lastMerge = mergedPrs[mergedPrs.length - 1]

    const subtaskOwners: Developer[] = []
    const seen = new Set<string>()
    for (const st of subtasks) {
      const owner = st.developer
      if (owner && !seen.has(owner.id)) {
        seen.add(owner.id)
        subtaskOwners.push(owner)
      }
    }

    const cycleTimeDays = issueCycleDays(issue, cal, developer?.id)
    const enriched: EnrichedIssue = {
      ...issue,
      developer,
      subtasks,
      subtaskOwners,
      branches: [...ownBranches, ...subBranches],
      prs: allPrs,
      cycleTimeDays,
      avgSubtaskCycleDays: average(
        subtasks.map((s) => s.cycleTimeDays).filter((v): v is number => v != null),
      ),
      timeToFirstPrDays:
        issue.startedAt && firstPr && firstPr.createdAt > issue.startedAt
          ? businessDaysBetween(issue.startedAt, firstPr.createdAt, cal, developer?.id)
          : undefined,
      timeToFirstReviewDays: firstReviewed?.timeToFirstReviewDays,
      timeToMergeDays: lastMerge?.timeToMergeDays,
      callouts: [],
    }
    enriched.callouts = computeCallouts(enriched, snapshot)
    return enriched
  })

  return {
    snapshot,
    team,
    cal,
    issues,
    subtasksByParent,
    prs,
    branches: snapshot.branches,
    devByEmail,
    devByGithub,
  }
}

function computeCallouts(issue: EnrichedIssue, snapshot: Snapshot): IssueCallout[] {
  const callouts: IssueCallout[] = []
  if (issue.prs.some((p) => p.largePr)) callouts.push('large-pr')
  if (issue.sdlc && issue.prs.length === 0) callouts.push('no-prs-sdlc')
  if (snapshot.mode !== 'date-range') {
    if (issue.carriedOver) callouts.push('carried-over')
    if (issue.addedLate) callouts.push('added-late')
  }
  const openSince = issue.startedAt ?? issue.created
  const end = issue.completedAt ?? snapshot.endDate
  if (!issue.completedAt && openSince && (new Date(end).getTime() - new Date(openSince).getTime()) / 86_400_000 > LONG_OPEN_DAYS) {
    callouts.push('long-open')
  }
  if (issue.subtasks.length > 0 && issue.subtasks.some((s) => !s.assigneeEmail)) {
    callouts.push('unassigned-subtasks')
  }
  return callouts
}

export const CALLOUT_LABELS: Record<IssueCallout, { label: string; tone: 'caution' | 'negative' | 'violet' | 'accent' }> = {
  'large-pr': { label: `Large PR (>${PR_SIZE_LARGE} LoC)`, tone: 'caution' },
  'no-prs-sdlc': { label: 'No PRs — SDLC flagged', tone: 'negative' },
  'carried-over': { label: 'Carried over', tone: 'violet' },
  'added-late': { label: 'Added late', tone: 'accent' },
  'long-open': { label: 'Long-open issue', tone: 'caution' },
  'unassigned-subtasks': { label: 'Unassigned sub-tasks', tone: 'caution' },
}
