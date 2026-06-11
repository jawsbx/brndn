import type { EnrichedData } from './enrich'
import { average, sum } from '@/lib/utils'

export interface SprintDeliveryMetrics {
  committedPoints: number
  deliveredPoints: number
  /** delivered / committed */
  commitmentAccuracy?: number
  /** completed issues / all issues */
  sprintCompletion?: number
  /** points added after start / committed */
  scopeCreep?: number
  /** carried-over issues / all issues */
  carryOverRate?: number
  avgIssueCycleDays?: number
  avgSubtaskCycleDays?: number
  issueCount: number
  completedCount: number
}

export function sprintDelivery(data: EnrichedData): SprintDeliveryMetrics {
  const issues = data.issues
  const completed = issues.filter((i) => i.statusCategory === 'done')
  const committedIssues = issues.filter((i) => !i.addedLate)
  const committedPoints = sum(committedIssues.map((i) => i.points ?? 0))
  const deliveredPoints = sum(completed.map((i) => i.points ?? 0))
  const addedPoints = sum(issues.filter((i) => i.addedLate).map((i) => i.points ?? 0))
  const carried = issues.filter((i) => i.carriedOver)

  const issueCycles = issues.map((i) => i.cycleTimeDays).filter((v): v is number => v != null)
  const subCycles = [...data.subtasksByParent.values()]
    .flat()
    .map((s) => s.cycleTimeDays)
    .filter((v): v is number => v != null)

  return {
    committedPoints,
    deliveredPoints,
    commitmentAccuracy: committedPoints > 0 ? deliveredPoints / committedPoints : undefined,
    sprintCompletion: issues.length > 0 ? completed.length / issues.length : undefined,
    scopeCreep: committedPoints > 0 ? addedPoints / committedPoints : undefined,
    carryOverRate: issues.length > 0 ? carried.length / issues.length : undefined,
    avgIssueCycleDays: average(issueCycles),
    avgSubtaskCycleDays: average(subCycles),
    issueCount: issues.length,
    completedCount: completed.length,
  }
}

export interface JiraHygieneMetrics {
  /** issues that were unassigned at sprint start / while To Do */
  unassignedIssueRate?: number
  unassignedIssueCount: number
  unassignedSubtaskRate?: number
  unassignedSubtaskCount: number
  /** stories with no point estimate */
  unestimatedRate?: number
  unestimatedCount: number
  /** stories without sub-tasks */
  noSubtaskRate?: number
  /** SDLC-flagged stories missing PRs — highest audit priority */
  sdlcMissingPrs: number
  sdlcTotal: number
  /** issues completed without ever entering an in-progress state */
  skippedWorkflowCount: number
}

export function jiraHygiene(data: EnrichedData): JiraHygieneMetrics {
  const issues = data.issues
  const subtasks = [...data.subtasksByParent.values()].flat()
  const unassigned = issues.filter((i) => i.unassignedAtStart)
  const unassignedSubs = subtasks.filter((s) => !s.assigneeEmail)
  const unestimated = issues.filter((i) => i.points == null && !i.isSubtask)
  const noSubs = issues.filter((i) => i.subtasks.length === 0)
  const sdlc = issues.filter((i) => i.sdlc)
  const skipped = issues.filter((i) => i.statusCategory === 'done' && !i.startedAt)

  const rate = (n: number, d: number) => (d > 0 ? n / d : undefined)
  return {
    unassignedIssueRate: rate(unassigned.length, issues.length),
    unassignedIssueCount: unassigned.length,
    unassignedSubtaskRate: rate(unassignedSubs.length, subtasks.length),
    unassignedSubtaskCount: unassignedSubs.length,
    unestimatedRate: rate(unestimated.length, issues.length),
    unestimatedCount: unestimated.length,
    noSubtaskRate: rate(noSubs.length, issues.length),
    sdlcMissingPrs: sdlc.filter((i) => i.prs.length === 0).length,
    sdlcTotal: sdlc.length,
    skippedWorkflowCount: skipped.length,
  }
}

export interface CodeHygieneMetrics {
  prCount: number
  mergedCount: number
  /** PRs whose title starts with the project key format */
  titleFormatRate?: number
  /** merged / all PRs in window */
  mergeRate?: number
  avgPrCycleDays?: number
  soloMergeRate?: number
  avgTimeToSubmitDays?: number
  avgTimeToFirstReviewDays?: number
  avgTimeToMergeDays?: number
  avgPrSize?: number
  /** distinct team reviewers participating / team size */
  reviewParticipation?: number
  largePrCount: number
  ghostedReviewCount: number
}

export function codeHygiene(data: EnrichedData): CodeHygieneMetrics {
  const prs = data.prs
  const merged = prs.filter((p) => p.state === 'merged')
  const teamLogins = new Set(data.team.developers.map((d) => d.githubId.toLowerCase()))
  const reviewers = new Set(
    prs.flatMap((p) => p.reviewers).map((r) => r.toLowerCase()).filter((r) => teamLogins.has(r)),
  )
  const rate = (n: number, d: number) => (d > 0 ? n / d : undefined)
  return {
    prCount: prs.length,
    mergedCount: merged.length,
    titleFormatRate: rate(prs.filter((p) => p.titleOk).length, prs.length),
    mergeRate: rate(merged.length, prs.length),
    avgPrCycleDays: average(
      merged.map((p) => p.timeToMergeDays).filter((v): v is number => v != null),
    ),
    soloMergeRate: rate(merged.filter((p) => p.soloMerge).length, merged.length),
    avgTimeToSubmitDays: average(
      prs.map((p) => p.timeToSubmitDays).filter((v): v is number => v != null),
    ),
    avgTimeToFirstReviewDays: average(
      prs.map((p) => p.timeToFirstReviewDays).filter((v): v is number => v != null),
    ),
    avgTimeToMergeDays: average(
      merged.map((p) => p.timeToMergeDays).filter((v): v is number => v != null),
    ),
    avgPrSize: average(prs.map((p) => p.codeSize)),
    reviewParticipation: rate(reviewers.size, data.team.developers.length),
    largePrCount: prs.filter((p) => p.largePr).length,
    ghostedReviewCount: prs.reduce((n, p) => n + p.ghostedReviewers.length, 0),
  }
}
