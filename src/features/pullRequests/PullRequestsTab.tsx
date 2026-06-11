import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ChevronUp, FolderGit2 } from 'lucide-react'
import { Avatar, AvatarStack } from '@/components/ui/avatar'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { SearchInput } from '@/components/ui/input'
import type { EnrichedData, EnrichedPr } from '@/metrics/enrich'
import { cn, formatDate, formatDays, formatNumber } from '@/lib/utils'

interface PrColumn {
  id: string
  header: string
  sortValue?: (pr: EnrichedPr) => number | string
  cell: (pr: EnrichedPr) => React.ReactNode
}

const STATE_TONE: Record<EnrichedPr['state'], BadgeTone> = {
  merged: 'violet',
  open: 'positive',
  closed: 'negative',
}

const COLUMNS: PrColumn[] = [
  {
    id: 'number',
    header: 'PR #',
    sortValue: (pr) => pr.number,
    cell: (pr) => (
      <a
        href={pr.url}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-semibold text-accent tabular-nums hover:underline"
      >
        #{pr.number}
      </a>
    ),
  },
  {
    id: 'title',
    header: 'Title',
    sortValue: (pr) => pr.title.toLowerCase(),
    cell: (pr) => (
      <span className="block max-w-sm min-w-48 truncate text-xs" title={pr.title}>
        {pr.title}
      </span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    sortValue: (pr) => pr.state,
    cell: (pr) => <Badge tone={STATE_TONE[pr.state]}>{pr.state}</Badge>,
  },
  {
    id: 'author',
    header: 'Author',
    sortValue: (pr) => pr.author.toLowerCase(),
    cell: (pr) => <Avatar githubId={pr.author} name={pr.author} />,
  },
  {
    id: 'reviewers',
    header: 'Reviewers',
    cell: (pr) =>
      pr.reviewers.length + pr.ghostedReviewers.length === 0 ? (
        <span className="text-xs text-ink-3">—</span>
      ) : (
        <AvatarStack
          people={[
            ...pr.reviewers.map((r) => ({ githubId: r, name: `${r} ✓ reviewed` })),
            ...pr.ghostedReviewers.map((r) => ({
              githubId: r,
              name: `${r} ⚠ did not review`,
              dimmed: true,
            })),
          ]}
        />
      ),
  },
  {
    id: 'movement',
    header: 'Movement',
    cell: (pr) => (
      <span className="font-mono text-[10.5px] text-ink-2" title={`${pr.headRef} → ${pr.baseRef}`}>
        {pr.headRef} → {pr.baseRef}
      </span>
    ),
  },
  {
    id: 'opened',
    header: 'Opened',
    sortValue: (pr) => pr.createdAt,
    cell: (pr) => <span className="text-xs tabular-nums">{formatDate(pr.createdAt)}</span>,
  },
  {
    id: 'merged',
    header: 'Merged',
    sortValue: (pr) => pr.mergedAt ?? '',
    cell: (pr) => <span className="text-xs tabular-nums">{formatDate(pr.mergedAt)}</span>,
  },
  {
    id: 'loc',
    header: 'LoC',
    sortValue: (pr) => pr.codeSize,
    cell: (pr) => (
      <span className={cn('text-xs tabular-nums', pr.largePr && 'font-semibold text-caution')}>
        {formatNumber(pr.codeSize)}
      </span>
    ),
  },
  {
    id: 'submit',
    header: 'To Submit',
    sortValue: (pr) => pr.timeToSubmitDays ?? -1,
    cell: (pr) => <span className="text-xs tabular-nums">{formatDays(pr.timeToSubmitDays)}</span>,
  },
  {
    id: 'review',
    header: 'First Review',
    sortValue: (pr) => pr.timeToFirstReviewDays ?? -1,
    cell: (pr) => <span className="text-xs tabular-nums">{formatDays(pr.timeToFirstReviewDays)}</span>,
  },
  {
    id: 'merge',
    header: 'To Merge',
    sortValue: (pr) => pr.timeToMergeDays ?? -1,
    cell: (pr) => <span className="text-xs tabular-nums">{formatDays(pr.timeToMergeDays)}</span>,
  },
]

export function PullRequestsTab({ data }: { data: EnrichedData }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ id: string; desc: boolean }>({ id: 'opened', desc: true })
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? data.prs.filter((pr) =>
          `${pr.repo} ${pr.number} ${pr.title} ${pr.author} ${pr.reviewers.join(' ')} ${pr.state}`
            .toLowerCase()
            .includes(q),
        )
      : data.prs
    const byRepo = new Map<string, EnrichedPr[]>()
    for (const pr of filtered) {
      const list = byRepo.get(pr.repo)
      if (list) list.push(pr)
      else byRepo.set(pr.repo, [pr])
    }
    const col = COLUMNS.find((c) => c.id === sort.id)
    for (const list of byRepo.values()) {
      if (col?.sortValue) {
        list.sort((a, b) => {
          const av = col.sortValue!(a)
          const bv = col.sortValue!(b)
          const cmp = av < bv ? -1 : av > bv ? 1 : 0
          return sort.desc ? -cmp : cmp
        })
      }
    }
    return [...byRepo.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [data.prs, query, sort])

  const toggleSort = (id: string) => {
    setSort((s) => (s.id === id ? { id, desc: !s.desc } : { id, desc: true }))
  }

  const toggleGroup = (repo: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(repo)) next.delete(repo)
      else next.add(repo)
      return next
    })
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-3 p-4">
      <SearchInput
        placeholder="Search pull requests…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-64"
      />
      {groups.length === 0 ? (
        <p className="rounded-card border border-line bg-surface px-3 py-10 text-center text-[13px] text-ink-3 shadow-card">
          No pull requests in this selection.
        </p>
      ) : (
        groups.map(([repo, prs]) => {
          const isCollapsed = collapsed.has(repo)
          return (
            <section key={repo} className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
              <button
                type="button"
                onClick={() => toggleGroup(repo)}
                className="flex w-full items-center gap-2 border-b border-line-2 bg-surface-2/50 px-3.5 py-2.5 text-left outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/60"
              >
                {isCollapsed ? (
                  <ChevronRight className="size-3.5 text-ink-3" />
                ) : (
                  <ChevronDown className="size-3.5 text-ink-3" />
                )}
                <FolderGit2 className="size-4 text-ink-3" />
                <span className="font-mono text-xs font-semibold">{repo}</span>
                <span className="ml-auto text-[11px] text-ink-3">
                  {prs.length} PR{prs.length === 1 ? '' : 's'} ·{' '}
                  {prs.filter((p) => p.state === 'merged').length} merged
                </span>
              </button>
              {!isCollapsed ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-max border-collapse text-left">
                    <thead>
                      <tr className="border-b border-line-2">
                        {COLUMNS.map((col) => (
                          <th
                            key={col.id}
                            onClick={col.sortValue ? () => toggleSort(col.id) : undefined}
                            className={cn(
                              'px-3 py-2 text-[10.5px] font-semibold tracking-wide whitespace-nowrap text-ink-3 uppercase select-none',
                              col.sortValue && 'cursor-pointer hover:text-ink',
                            )}
                          >
                            <span className="inline-flex items-center gap-1">
                              {col.header}
                              {sort.id === col.id ? (
                                sort.desc ? (
                                  <ChevronDown className="size-3" />
                                ) : (
                                  <ChevronUp className="size-3" />
                                )
                              ) : null}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {prs.map((pr) => {
                        const badges = prBadges(pr)
                        return (
                          <PrRows key={pr.number} pr={pr} badges={badges} />
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          )
        })
      )}
    </div>
  )
}

function prBadges(pr: EnrichedPr): Array<{ label: string; tone: BadgeTone }> {
  const badges: Array<{ label: string; tone: BadgeTone }> = []
  if (pr.largePr) badges.push({ label: `Large PR (${formatNumber(pr.codeSize)} LoC)`, tone: 'caution' })
  if (pr.ghostedReviewers.length > 0)
    badges.push({ label: `Ghosted review: ${pr.ghostedReviewers.join(', ')}`, tone: 'caution' })
  if (pr.soloMerge) badges.push({ label: 'Solo merge', tone: 'negative' })
  if (!pr.titleOk) badges.push({ label: 'Title missing Jira key', tone: 'accent' })
  return badges
}

function PrRows({ pr, badges }: { pr: EnrichedPr; badges: Array<{ label: string; tone: BadgeTone }> }) {
  return (
    <>
      <tr className={cn('transition-colors hover:bg-surface-2/60', badges.length === 0 && 'border-b border-line-2 last:border-b-0')}>
        {COLUMNS.map((col) => (
          <td key={col.id} className="px-3 py-2.5 align-middle">
            {col.cell(pr)}
          </td>
        ))}
      </tr>
      {badges.length > 0 ? (
        <tr className="border-b border-line-2 last:border-b-0">
          <td colSpan={COLUMNS.length} className="px-3 pt-0 pb-2.5">
            <div className="flex flex-wrap gap-1.5 pl-1">
              {badges.map((b) => (
                <Badge key={b.label} tone={b.tone}>
                  {b.label}
                </Badge>
              ))}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  )
}
