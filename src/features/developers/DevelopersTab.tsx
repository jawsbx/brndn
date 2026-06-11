import { useMemo } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Avatar } from '@/components/ui/avatar'
import { DataTable } from '@/components/ui/data-table'
import { CellButton, Popover } from '@/components/ui/popover'
import { rollupDevelopers, type DevRollup } from '@/metrics/developers'
import type { EnrichedData } from '@/metrics/enrich'
import { formatDays, formatNumber } from '@/lib/utils'
import {
  BranchCardList,
  IssueCardList,
  PrCardList,
  SubtaskCardList,
} from '@/features/shared/detailCards'

export function DevelopersTab({ data }: { data: EnrichedData }) {
  const rollups = useMemo(() => rollupDevelopers(data), [data])

  const columns = useMemo<ColumnDef<DevRollup, unknown>[]>(
    () => [
      {
        id: 'developer',
        header: 'Developer',
        accessorFn: (r) => r.developer.name,
        cell: ({ row }) => (
          <span className="flex min-w-44 items-center gap-2.5">
            <Avatar githubId={row.original.developer.githubId} name={row.original.developer.name} />
            <span className="text-[13px] font-medium">{row.original.developer.name}</span>
          </span>
        ),
      },
      {
        id: 'issues',
        header: 'Issues',
        accessorFn: (r) => r.issues.length,
        cell: ({ row }) =>
          row.original.issues.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover width="w-[480px]" trigger={<CellButton>{row.original.issues.length}</CellButton>}>
              <IssueCardList issues={row.original.issues} />
            </Popover>
          ),
      },
      {
        id: 'subtasks',
        header: 'Sub-tasks',
        accessorFn: (r) => r.subtasks.length,
        cell: ({ row }) =>
          row.original.subtasks.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover width="w-[480px]" trigger={<CellButton>{row.original.subtasks.length}</CellButton>}>
              <SubtaskCardList subtasks={row.original.subtasks} />
            </Popover>
          ),
      },
      plain('points', 'Points Delivered', (r) => formatNumber(r.pointsDelivered), (r) => r.pointsDelivered),
      plain('issueCycle', 'Issue Cycle', (r) => formatDays(r.avgIssueCycleDays), (r) => r.avgIssueCycleDays ?? -1),
      plain('subCycle', 'Sub-task Cycle', (r) => formatDays(r.avgSubtaskCycleDays), (r) => r.avgSubtaskCycleDays ?? -1),
      {
        id: 'branches',
        header: 'Branches',
        accessorFn: (r) => r.branches.length,
        cell: ({ row }) =>
          row.original.branches.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover width="w-[440px]" trigger={<CellButton>{row.original.branches.length}</CellButton>}>
              <BranchCardList branches={row.original.branches} />
            </Popover>
          ),
      },
      {
        id: 'authored',
        header: 'PRs Authored',
        accessorFn: (r) => r.prsAuthored.length,
        cell: ({ row }) =>
          row.original.prsAuthored.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover width="w-[520px]" trigger={<CellButton>{row.original.prsAuthored.length}</CellButton>}>
              <PrCardList prs={row.original.prsAuthored} />
            </Popover>
          ),
      },
      {
        id: 'reviewed',
        header: 'PRs Reviewed',
        accessorFn: (r) => r.prsReviewed.length,
        cell: ({ row }) =>
          row.original.prsReviewed.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover width="w-[520px]" trigger={<CellButton>{row.original.prsReviewed.length}</CellButton>}>
              <PrCardList prs={row.original.prsReviewed} />
            </Popover>
          ),
      },
      plain('prSize', 'Avg PR Size', (r) => formatNumber(r.avgPrSize), (r) => r.avgPrSize ?? -1),
      plain('toSubmit', 'To Submit PR', (r) => formatDays(r.avgTimeToSubmitDays), (r) => r.avgTimeToSubmitDays ?? -1),
      plain('toReview', 'To Review PR', (r) => formatDays(r.avgTimeToReviewDays), (r) => r.avgTimeToReviewDays ?? -1),
      {
        id: 'solo',
        header: 'Solo Merges',
        accessorFn: (r) => r.soloMerges,
        cell: ({ row }) => (
          <span className={`text-xs tabular-nums ${row.original.soloMerges > 0 ? 'font-semibold text-negative' : ''}`}>
            {row.original.soloMerges}
          </span>
        ),
      },
      {
        id: 'ghosted',
        header: 'Ghosted Reviews',
        accessorFn: (r) => r.ghostedReviews,
        cell: ({ row }) => (
          <span className={`text-xs tabular-nums ${row.original.ghostedReviews > 0 ? 'font-semibold text-caution' : ''}`}>
            {row.original.ghostedReviews}
          </span>
        ),
      },
      plain('turnaround', 'Review Turnaround', (r) => formatDays(r.avgReviewTurnaroundDays), (r) => r.avgReviewTurnaroundDays ?? -1),
    ],
    [],
  )

  return (
    <div className="mx-auto max-w-[1500px] p-4">
      <DataTable
        data={rollups}
        columns={columns}
        searchPlaceholder="Search developers…"
        initialSorting={[{ id: 'points', desc: true }]}
        emptyMessage="Add developers to this team to see their activity."
      />
    </div>
  )
}

function plain(
  id: string,
  header: string,
  display: (r: DevRollup) => string,
  sortValue: (r: DevRollup) => number,
): ColumnDef<DevRollup, unknown> {
  return {
    id,
    header,
    accessorFn: sortValue,
    cell: ({ row }) => <span className="text-xs tabular-nums">{display(row.original)}</span>,
  }
}
