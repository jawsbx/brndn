import { CalendarDays, GitPullRequest, Kanban, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { SectionCard, StatTile } from '@/components/ui/section'
import { codeHygiene, jiraHygiene, sprintDelivery } from '@/metrics/delivery'
import type { EnrichedData } from '@/metrics/enrich'
import { formatDate, formatDays, formatNumber, formatPercent } from '@/lib/utils'
import { Leaderboard } from './Leaderboard'
import { CalendarEditor } from './CalendarEditor'

export function OverviewTab({ data }: { data: EnrichedData }) {
  const { snapshot } = data
  const delivery = sprintDelivery(data)
  const hygiene = jiraHygiene(data)
  const code = codeHygiene(data)
  const isSprint = snapshot.mode !== 'date-range'

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      {/* Banner */}
      <section className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card border border-line bg-gradient-to-r from-accent-soft to-violet-soft px-5 py-4">
        <div>
          <div className="text-lg font-semibold tracking-[-0.02em]">{snapshot.label}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-2">
            <CalendarDays className="size-3.5" />
            {formatDate(snapshot.startDate)} → {formatDate(snapshot.endDate)}
            <span className="text-ink-3">· fetched {formatDate(snapshot.fetchedAt)}</span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {snapshot.projectKeys.map((key) => (
            <Badge key={key} tone="accent">
              <Kanban className="size-3" /> {key}
            </Badge>
          ))}
          {snapshot.sprints
            .filter((s, i, arr) => arr.findIndex((x) => x.name === s.name) === i)
            .map((s) => (
              <Badge key={s.id} title={`${s.state} · board ${s.boardId}`}>
                {s.name}
              </Badge>
            ))}
        </div>
      </section>

      {/* Sprint delivery */}
      <SectionCard
        title="Sprint Delivery"
        subtitle={
          isSprint
            ? `${delivery.completedCount} of ${delivery.issueCount} issues completed`
            : `${delivery.completedCount} of ${delivery.issueCount} issues completed in window (kanban — sprint metrics approximate)`
        }
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          <StatTile label="Velocity" value={formatNumber(delivery.deliveredPoints)} detail="points delivered" />
          <StatTile label="Committed" value={formatNumber(delivery.committedPoints)} detail="points at start" />
          <StatTile
            label="Commitment accuracy"
            value={formatPercent(delivery.commitmentAccuracy)}
            tone={tone(delivery.commitmentAccuracy, 0.85, 0.6)}
          />
          <StatTile
            label="Sprint completion"
            value={formatPercent(delivery.sprintCompletion)}
            tone={tone(delivery.sprintCompletion, 0.85, 0.6)}
          />
          <StatTile
            label="Scope creep"
            value={formatPercent(delivery.scopeCreep)}
            tone={toneInverse(delivery.scopeCreep, 0.1, 0.25)}
            detail="points added late"
          />
          <StatTile
            label="Carry-over rate"
            value={formatPercent(delivery.carryOverRate)}
            tone={toneInverse(delivery.carryOverRate, 0.1, 0.25)}
          />
          <StatTile label="Avg issue cycle" value={formatDays(delivery.avgIssueCycleDays)} detail="business days" />
          <StatTile label="Avg sub-task cycle" value={formatDays(delivery.avgSubtaskCycleDays)} detail="business days" />
        </div>
      </SectionCard>

      {/* Jira hygiene */}
      <SectionCard
        title="Jira Hygiene"
        subtitle="Backlog and sprint discipline"
        actions={
          hygiene.sdlcTotal > 0 ? (
            <Badge tone={hygiene.sdlcMissingPrs > 0 ? 'negative' : 'positive'}>
              <ShieldAlert className="size-3" />
              SDLC: {hygiene.sdlcMissingPrs > 0 ? `${hygiene.sdlcMissingPrs} missing code` : 'all audited'}
            </Badge>
          ) : undefined
        }
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <StatTile
            label="Unassigned issues"
            value={formatPercent(hygiene.unassignedIssueRate)}
            detail={`${hygiene.unassignedIssueCount} at ${isSprint ? 'sprint start' : 'To Do'}`}
            tone={toneInverse(hygiene.unassignedIssueRate, 0.05, 0.2)}
          />
          <StatTile
            label="Unassigned sub-tasks"
            value={formatPercent(hygiene.unassignedSubtaskRate)}
            detail={`${hygiene.unassignedSubtaskCount} sub-tasks`}
            tone={toneInverse(hygiene.unassignedSubtaskRate, 0.05, 0.2)}
          />
          <StatTile
            label="Unestimated stories"
            value={formatPercent(hygiene.unestimatedRate)}
            detail={`${hygiene.unestimatedCount} without points`}
            tone={toneInverse(hygiene.unestimatedRate, 0.05, 0.25)}
          />
          <StatTile
            label="Stories w/o sub-tasks"
            value={formatPercent(hygiene.noSubtaskRate)}
            tone={toneInverse(hygiene.noSubtaskRate, 0.25, 0.5)}
          />
          <StatTile
            label="SDLC flagged"
            value={`${hygiene.sdlcMissingPrs}/${hygiene.sdlcTotal}`}
            detail="missing PRs / total"
            tone={hygiene.sdlcMissingPrs > 0 ? 'negative' : hygiene.sdlcTotal > 0 ? 'positive' : undefined}
          />
          <StatTile
            label="Skipped workflow"
            value={formatNumber(hygiene.skippedWorkflowCount)}
            detail="done without in-progress"
            tone={hygiene.skippedWorkflowCount > 0 ? 'caution' : undefined}
          />
        </div>
      </SectionCard>

      {/* Code hygiene */}
      <SectionCard
        title="Code Hygiene"
        subtitle={`${code.prCount} pull requests · ${code.mergedCount} merged`}
        actions={
          <Badge tone="neutral">
            <GitPullRequest className="size-3" /> {code.largePrCount} large ·{' '}
            {code.ghostedReviewCount} ghosted
          </Badge>
        }
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-9">
          <StatTile
            label="PR title format"
            value={formatPercent(code.titleFormatRate)}
            detail="KEY-### Title"
            tone={tone(code.titleFormatRate, 0.9, 0.6)}
          />
          <StatTile label="Merge rate" value={formatPercent(code.mergeRate)} tone={tone(code.mergeRate, 0.8, 0.5)} />
          <StatTile label="Avg PR cycle" value={formatDays(code.avgPrCycleDays)} detail="open → merge" />
          <StatTile
            label="Solo merge rate"
            value={formatPercent(code.soloMergeRate)}
            detail="merged unreviewed"
            tone={toneInverse(code.soloMergeRate, 0.02, 0.1)}
          />
          <StatTile label="Time to first PR" value={formatDays(code.avgTimeToSubmitDays)} detail="first commit → open" />
          <StatTile label="Time to first review" value={formatDays(code.avgTimeToFirstReviewDays)} />
          <StatTile label="Time to merge" value={formatDays(code.avgTimeToMergeDays)} />
          <StatTile
            label="Avg PR size"
            value={formatNumber(code.avgPrSize)}
            detail="LoC excl. tests"
            tone={code.avgPrSize != null && code.avgPrSize > 400 ? 'caution' : undefined}
          />
          <StatTile
            label="Review participation"
            value={formatPercent(code.reviewParticipation)}
            detail="of team reviewing"
            tone={tone(code.reviewParticipation, 0.7, 0.4)}
          />
        </div>
      </SectionCard>

      <Leaderboard data={data} />
      <CalendarEditor team={data.team} />
    </div>
  )
}

function tone(v: number | undefined, good: number, bad: number) {
  if (v == null) return undefined
  return v >= good ? ('positive' as const) : v < bad ? ('negative' as const) : ('caution' as const)
}

function toneInverse(v: number | undefined, good: number, bad: number) {
  if (v == null) return undefined
  return v <= good ? ('positive' as const) : v > bad ? ('negative' as const) : ('caution' as const)
}
