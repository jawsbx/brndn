import { useMemo } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Avatar, AvatarStack } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { DataTable } from '@/components/ui/data-table'
import { CellButton, Popover } from '@/components/ui/popover'
import { CALLOUT_LABELS, type EnrichedData, type EnrichedIssue } from '@/metrics/enrich'
import { formatDays, formatPercent } from '@/lib/utils'
import {
  BranchCardList,
  IssueLink,
  PrCardList,
  SubtaskCardList,
} from '@/features/shared/detailCards'

export function StoriesTab({ data }: { data: EnrichedData }) {
  const columns = useMemo<ColumnDef<EnrichedIssue, unknown>[]>(
    () => [
      {
        id: 'issue',
        header: 'Issue',
        accessorFn: (i) => `${i.key} ${i.summary}`,
        cell: ({ row }) => (
          <div className="flex max-w-md min-w-60 items-baseline gap-2">
            <IssueLink issueKey={row.original.key} className="shrink-0 text-xs font-semibold" />
            <span className="truncate" title={row.original.summary}>
              {row.original.summary}
            </span>
          </div>
        ),
      },
      {
        id: 'assignee',
        header: 'Assignee',
        accessorFn: (i) => i.assigneeName ?? '',
        cell: ({ row }) =>
          row.original.assigneeName ? (
            <Avatar
              githubId={row.original.developer?.githubId}
              name={row.original.assigneeName}
            />
          ) : (
            <span className="text-xs text-ink-3">—</span>
          ),
      },
      {
        id: 'additional',
        header: 'Add’l Assignees',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.subtaskOwners.length > 0 ? (
            <AvatarStack
              people={row.original.subtaskOwners.map((d) => ({ githubId: d.githubId, name: d.name }))}
            />
          ) : (
            <span className="text-xs text-ink-3">—</span>
          ),
      },
      {
        id: 'status',
        header: 'Status',
        accessorFn: (i) => i.status,
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.statusCategory === 'done'
                ? 'positive'
                : row.original.statusCategory === 'indeterminate'
                  ? 'accent'
                  : 'neutral'
            }
          >
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: 'subtasks',
        header: 'Sub-tasks',
        accessorFn: (i) => i.subtasks.length,
        cell: ({ row }) => {
          const subs = row.original.subtasks
          if (subs.length === 0) return <span className="text-xs text-ink-3">—</span>
          const done = subs.filter((s) => s.statusCategory === 'done').length
          return (
            <Popover
              width="w-[480px]"
              trigger={
                <CellButton>
                  {done}/{subs.length} ({formatPercent(done / subs.length)})
                </CellButton>
              }
            >
              <SubtaskCardList subtasks={subs} />
            </Popover>
          )
        },
      },
      numCol('issueCycle', 'Issue Cycle', (i) => i.cycleTimeDays),
      numCol('subCycle', 'Sub-task Cycle', (i) => i.avgSubtaskCycleDays),
      {
        id: 'branches',
        header: 'Branches',
        accessorFn: (i) => i.branches.length,
        cell: ({ row }) =>
          row.original.branches.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover
              width="w-[440px]"
              trigger={<CellButton>{row.original.branches.length}</CellButton>}
            >
              <BranchCardList branches={row.original.branches} />
            </Popover>
          ),
      },
      {
        id: 'prs',
        header: 'PRs',
        accessorFn: (i) => i.prs.length,
        cell: ({ row }) =>
          row.original.prs.length === 0 ? (
            <span className="text-xs text-ink-3">0</span>
          ) : (
            <Popover width="w-[520px]" trigger={<CellButton>{row.original.prs.length}</CellButton>}>
              <PrCardList prs={row.original.prs} />
            </Popover>
          ),
      },
      numCol('toPr', 'To Submit PR', (i) => i.timeToFirstPrDays),
      numCol('toReview', 'To Review PR', (i) => i.timeToFirstReviewDays),
      numCol('toMerge', 'To Merge PR', (i) => i.timeToMergeDays),
    ],
    [],
  )

  return (
    <div className="mx-auto max-w-[1500px] p-4">
      <DataTable
        data={data.issues}
        columns={columns}
        searchPlaceholder="Search issues…"
        initialSorting={[{ id: 'issue', desc: false }]}
        renderRowExtra={(row) =>
          row.original.callouts.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pl-1">
              {row.original.callouts.map((c) => (
                <Badge key={c} tone={CALLOUT_LABELS[c].tone}>
                  {CALLOUT_LABELS[c].label}
                </Badge>
              ))}
            </div>
          ) : null
        }
      />
    </div>
  )
}

function numCol(
  id: string,
  header: string,
  value: (i: EnrichedIssue) => number | undefined,
): ColumnDef<EnrichedIssue, unknown> {
  return {
    id,
    header,
    accessorFn: (i) => value(i) ?? -1,
    cell: ({ row }) => <span className="text-xs tabular-nums">{formatDays(value(row.original))}</span>,
  }
}
