import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Trophy } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { SectionCard } from '@/components/ui/section'
import { Segmented } from '@/components/ui/tabs'
import { db } from '@/data/db'
import { buildEnriched, type EnrichedData } from '@/metrics/enrich'
import {
  buildLeaderboard,
  LEADERBOARD_CRITERIA,
  rollupDevelopers,
} from '@/metrics/developers'
import { formatDays, formatNumber } from '@/lib/utils'
import type { Snapshot } from '@/types'

/** Merges every saved snapshot for the team into one union dataset. */
function mergeSnapshots(snapshots: Snapshot[]): Snapshot | null {
  if (snapshots.length === 0) return null
  const sorted = [...snapshots].sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt))
  const issues = new Map<string, Snapshot['issues'][number]>()
  const subtasks = new Map<string, Snapshot['subtasks'][number]>()
  const prs = new Map<string, Snapshot['prs'][number]>()
  const branches = new Map<string, Snapshot['branches'][number]>()
  for (const snap of sorted) {
    for (const i of snap.issues) issues.set(i.key, i)
    for (const s of snap.subtasks) subtasks.set(s.key, s)
    for (const p of snap.prs) prs.set(`${p.repo}#${p.number}`, p)
    for (const b of snap.branches) branches.set(`${b.repo}:${b.name}`, b)
  }
  const last = sorted[sorted.length - 1]
  return {
    ...last,
    id: 'merged',
    rangeKey: 'merged',
    label: 'All saved selections',
    startDate: sorted.map((s) => s.startDate).sort()[0],
    endDate: sorted.map((s) => s.endDate).sort().at(-1)!,
    projectKeys: [...new Set(sorted.flatMap((s) => s.projectKeys))],
    sprints: sorted.flatMap((s) => s.sprints),
    issues: [...issues.values()],
    subtasks: [...subtasks.values()],
    prs: [...prs.values()],
    branches: [...branches.values()],
  }
}

export function Leaderboard({ data }: { data: EnrichedData }) {
  const [scope, setScope] = useState<'current' | 'overall'>('current')
  const allSnapshots = useLiveQuery(
    () => db.snapshots.where('teamId').equals(data.team.id).toArray(),
    [data.team.id],
    [] as Snapshot[],
  )
  const calendar = useLiveQuery(() => db.calendars.get(data.team.id), [data.team.id])

  const rows = useMemo(() => {
    const source =
      scope === 'current'
        ? data
        : (() => {
            const merged = mergeSnapshots(allSnapshots)
            return merged ? buildEnriched(merged, data.team, calendar) : data
          })()
    return buildLeaderboard(rollupDevelopers(source))
  }, [scope, data, allSnapshots, calendar])

  return (
    <SectionCard
      title="Developer Leaderboard"
      subtitle="Normalized rank across sub-tasks, reviews, points, comments, PR size, cycle and review speed, merge attempts, and solo merges"
      actions={
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { value: 'current', label: 'Current selection' },
            { value: 'overall', label: 'Overall' },
          ]}
        />
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-ink-3">Add developers to the team to rank them.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left">
            <thead>
              <tr className="border-b border-line-2 text-[10.5px] font-semibold tracking-wide text-ink-3 uppercase">
                <th className="px-2 py-2">#</th>
                <th className="px-2 py-2">Developer</th>
                <th className="px-2 py-2">Score</th>
                {LEADERBOARD_CRITERIA.map((c) => (
                  <th key={c.key} className="px-2 py-2 whitespace-nowrap" title={c.label}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.rollup.developer.id} className="border-b border-line-2 last:border-b-0 hover:bg-surface-2/50">
                  <td className="px-2 py-2.5 text-[13px] font-semibold tabular-nums">
                    {row.rank === 1 ? (
                      <span className="inline-flex items-center gap-1 text-caution">
                        <Trophy className="size-3.5" />1
                      </span>
                    ) : (
                      row.rank
                    )}
                  </td>
                  <td className="px-2 py-2.5">
                    <span className="flex items-center gap-2">
                      <Avatar githubId={row.rollup.developer.githubId} name={row.rollup.developer.name} />
                      <span className="text-[13px] font-medium">{row.rollup.developer.name}</span>
                    </span>
                  </td>
                  <td className="px-2 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
                        <span
                          className="block h-full rounded-full bg-accent"
                          style={{ width: `${Math.round(row.total)}%` }}
                        />
                      </span>
                      <span className="text-xs font-semibold tabular-nums">{Math.round(row.total)}</span>
                    </span>
                  </td>
                  <CriterionCells row={row} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}

function CriterionCells({ row }: { row: ReturnType<typeof buildLeaderboard>[number] }) {
  const r = row.rollup
  const values: Array<string> = [
    formatNumber(r.subtasks.length),
    formatNumber(r.prsReviewed.length),
    formatNumber(r.pointsDelivered),
    formatNumber(r.reviewCommentCount),
    formatNumber(r.avgPrSize),
    formatDays(r.avgSubtaskCycleDays),
    formatDays(r.avgTimeToSubmitDays),
    formatDays(r.avgReviewTurnaroundDays),
    formatDays(r.avgTimeToMergeDays),
    formatNumber(r.avgMergeAttempts, 1),
    formatNumber(r.soloMerges),
  ]
  return (
    <>
      {values.map((v, i) => (
        <td key={i} className="px-2 py-2.5 text-xs text-ink-2 tabular-nums">
          {v}
        </td>
      ))}
    </>
  )
}
