import type { BranchInfo, Developer } from '@/types'
import type { EnrichedData, EnrichedIssue, EnrichedPr } from './enrich'
import { businessDaysBetween } from './businessDays'
import { average, sum } from '@/lib/utils'

export interface DevRollup {
  developer: Developer
  issues: EnrichedIssue[]
  subtasks: EnrichedIssue[]
  pointsDelivered: number
  avgIssueCycleDays?: number
  avgSubtaskCycleDays?: number
  branches: BranchInfo[]
  prsAuthored: EnrichedPr[]
  prsReviewed: EnrichedPr[]
  reviewCommentCount: number
  avgPrSize?: number
  avgTimeToSubmitDays?: number
  /** how quickly this developer reviews PRs they were asked to review */
  avgReviewTurnaroundDays?: number
  /** time-to-first-review on PRs they authored */
  avgTimeToReviewDays?: number
  avgTimeToMergeDays?: number
  avgMergeAttempts?: number
  soloMerges: number
  ghostedReviews: number
}

export function rollupDevelopers(data: EnrichedData): DevRollup[] {
  const subtasks = [...data.subtasksByParent.values()].flat()
  return data.team.developers.map((dev) => {
    const email = dev.email.toLowerCase()
    const login = dev.githubId.toLowerCase()
    const issues = data.issues.filter((i) => i.assigneeEmail === email)
    const ownSubtasks = subtasks.filter((s) => s.assigneeEmail === email)
    const prsAuthored = data.prs.filter((p) => p.author.toLowerCase() === login)
    const prsReviewed = data.prs.filter((p) =>
      p.reviewers.some((r) => r.toLowerCase() === login),
    )
    const merged = prsAuthored.filter((p) => p.state === 'merged')

    const turnarounds = prsReviewed
      .map((p) => {
        const first = p.reviews.find((r) => r.author.toLowerCase() === login)
        return first ? businessDaysBetween(p.createdAt, first.submittedAt, data.cal, dev.id) : undefined
      })
      .filter((v): v is number => v != null)

    const branchOwner = new RegExp(`(^|[/_-])${escapeRe(dev.githubId)}([/_-]|$)`, 'i')
    const branches = data.branches.filter(
      (b) =>
        branchOwner.test(b.name) ||
        b.issueKeys.some((k) => issues.some((i) => i.key === k) || ownSubtasks.some((s) => s.key === k)),
    )

    return {
      developer: dev,
      issues,
      subtasks: ownSubtasks,
      pointsDelivered: sum(
        issues.filter((i) => i.statusCategory === 'done').map((i) => i.points ?? 0),
      ),
      avgIssueCycleDays: average(numbers(issues.map((i) => i.cycleTimeDays))),
      avgSubtaskCycleDays: average(numbers(ownSubtasks.map((s) => s.cycleTimeDays))),
      branches,
      prsAuthored,
      prsReviewed,
      reviewCommentCount: sum(
        data.prs.map((p) => {
          const entry = Object.entries(p.reviewComments).find(
            ([author]) => author.toLowerCase() === login && author.toLowerCase() !== p.author.toLowerCase(),
          )
          return entry ? entry[1] : 0
        }),
      ),
      avgPrSize: average(prsAuthored.map((p) => p.codeSize)),
      avgTimeToSubmitDays: average(numbers(prsAuthored.map((p) => p.timeToSubmitDays))),
      avgReviewTurnaroundDays: average(turnarounds),
      avgTimeToReviewDays: average(numbers(prsAuthored.map((p) => p.timeToFirstReviewDays))),
      avgTimeToMergeDays: average(numbers(merged.map((p) => p.timeToMergeDays))),
      avgMergeAttempts: average(merged.map((p) => p.mergeAttempts)),
      soloMerges: merged.filter((p) => p.soloMerge).length,
      ghostedReviews: data.prs.filter((p) =>
        p.ghostedReviewers.some((g) => g.toLowerCase() === login),
      ).length,
    }
  })
}

function numbers(values: Array<number | undefined>): number[] {
  return values.filter((v): v is number => v != null)
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ── Leaderboard ──────────────────────────────────────────────────────────────

export interface LeaderboardCriterion {
  key: string
  label: string
  /** true when a higher raw value is better */
  higherIsBetter: boolean
  value: (r: DevRollup) => number | undefined
}

export const LEADERBOARD_CRITERIA: LeaderboardCriterion[] = [
  { key: 'subtasks', label: 'Sub-tasks taken', higherIsBetter: true, value: (r) => r.subtasks.length },
  { key: 'reviews', label: 'PR reviews given', higherIsBetter: true, value: (r) => r.prsReviewed.length },
  { key: 'points', label: 'Points delivered', higherIsBetter: true, value: (r) => r.pointsDelivered },
  { key: 'comments', label: 'Review comments', higherIsBetter: true, value: (r) => r.reviewCommentCount },
  { key: 'prSize', label: 'Avg PR size', higherIsBetter: false, value: (r) => r.avgPrSize },
  { key: 'subCycle', label: 'Sub-task cycle time', higherIsBetter: false, value: (r) => r.avgSubtaskCycleDays },
  { key: 'submit', label: 'Time to first PR', higherIsBetter: false, value: (r) => r.avgTimeToSubmitDays },
  { key: 'turnaround', label: 'Review turnaround', higherIsBetter: false, value: (r) => r.avgReviewTurnaroundDays },
  { key: 'merge', label: 'Time to merge', higherIsBetter: false, value: (r) => r.avgTimeToMergeDays },
  { key: 'attempts', label: 'Merge attempts', higherIsBetter: false, value: (r) => r.avgMergeAttempts },
  { key: 'solo', label: 'Solo merges', higherIsBetter: false, value: (r) => r.soloMerges },
]

export interface LeaderboardRow {
  rollup: DevRollup
  /** 0..1 normalized score per criterion key */
  scores: Record<string, number | undefined>
  total: number
  rank: number
}

/**
 * Min–max normalizes each criterion across the team (inverted where lower is
 * better) and averages available criteria into a 0–100 total.
 */
export function buildLeaderboard(rollups: DevRollup[]): LeaderboardRow[] {
  const rows: LeaderboardRow[] = rollups.map((rollup) => ({ rollup, scores: {}, total: 0, rank: 0 }))
  for (const criterion of LEADERBOARD_CRITERIA) {
    const values = rollups.map((r) => criterion.value(r))
    const present = values.filter((v): v is number => v != null && Number.isFinite(v))
    if (present.length === 0) continue
    const min = Math.min(...present)
    const max = Math.max(...present)
    rows.forEach((row, i) => {
      const v = values[i]
      if (v == null || !Number.isFinite(v)) {
        row.scores[criterion.key] = undefined
        return
      }
      const norm = max === min ? 1 : (v - min) / (max - min)
      row.scores[criterion.key] = criterion.higherIsBetter ? norm : 1 - norm
    })
  }
  for (const row of rows) {
    const available = LEADERBOARD_CRITERIA.map((c) => row.scores[c.key]).filter(
      (v): v is number => v != null,
    )
    row.total = available.length > 0 ? (sum(available) / available.length) * 100 : 0
  }
  rows.sort((a, b) => b.total - a.total)
  rows.forEach((row, i) => {
    row.rank = i + 1
  })
  return rows
}
