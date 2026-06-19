import { useLiveQuery } from 'dexie-react-hooks'
import { ExternalLink, GitBranch, GitMerge, GitPullRequest } from 'lucide-react'
import { Avatar, AvatarStack } from '@/components/ui/avatar'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { db } from '@/data/db'
import { issueUrl } from '@/api/jira'
import type { EnrichedIssue, EnrichedPr } from '@/metrics/enrich'
import type { BranchInfo, StatusCategory } from '@/types'
import { formatDate, formatDays } from '@/lib/utils'

export function useJiraBaseUrl(): string {
  const row = useLiveQuery(() => db.config.get('settings'), [])
  return row?.value.jiraBaseUrl ?? ''
}

export function IssueLink({ issueKey, className }: { issueKey: string; className?: string }) {
  const baseUrl = useJiraBaseUrl()
  if (!baseUrl) return <span className={className}>{issueKey}</span>
  return (
    <a
      href={issueUrl(baseUrl, issueKey)}
      target="_blank"
      rel="noreferrer"
      className={`text-accent hover:underline ${className ?? ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      {issueKey}
    </a>
  )
}

export function statusCategoryTone(category: StatusCategory): BadgeTone {
  return category === 'done' ? 'positive' : category === 'indeterminate' ? 'accent' : 'neutral'
}

export const PR_STATE_TONE: Record<EnrichedPr['state'], BadgeTone> = {
  merged: 'violet',
  open: 'positive',
  closed: 'negative',
}

export function PrCard({ pr }: { pr: EnrichedPr }) {
  return (
    <article className="rounded-xl border border-line-2 bg-surface p-3 shadow-card">
      <header className="flex items-center gap-2">
        {pr.state === 'merged' ? (
          <GitMerge className="size-4 shrink-0 text-violet" />
        ) : (
          <GitPullRequest
            className={`size-4 shrink-0 ${pr.state === 'open' ? 'text-positive' : 'text-negative'}`}
          />
        )}
        <a
          href={pr.url}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 flex-1 truncate text-xs font-semibold text-accent hover:underline"
        >
          #{pr.number} {pr.title}
        </a>
        <Badge tone={PR_STATE_TONE[pr.state]}>{pr.state}</Badge>
      </header>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-ink-2">
        <span className="flex items-center gap-1.5">
          <Avatar githubId={pr.author} name={pr.author} size="sm" /> {pr.author}
        </span>
        {pr.reviewers.length > 0 || pr.ghostedReviewers.length > 0 ? (
          <span className="flex items-center gap-1.5">
            reviewers
            <AvatarStack
              people={[
                ...pr.reviewers.map((r) => ({ githubId: r, name: r })),
                ...pr.ghostedReviewers.map((r) => ({ githubId: r, name: `${r} (no review)`, dimmed: true })),
              ]}
            />
          </span>
        ) : null}
        <span className="font-mono text-[10px] text-ink-3">{pr.repo}</span>
        <span className="font-mono text-[10px] text-ink-3">
          {pr.headRef} → {pr.baseRef}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge tone={pr.largePr ? 'caution' : 'neutral'}>{pr.codeSize} LoC (excl. tests)</Badge>
        <Badge>review {formatDays(pr.timeToFirstReviewDays)}</Badge>
        <Badge>merge {formatDays(pr.timeToMergeDays)}</Badge>
        {pr.soloMerge ? <Badge tone="negative">solo merge</Badge> : null}
        {pr.ghostedReviewers.length > 0 ? (
          <Badge tone="caution">ghosted: {pr.ghostedReviewers.join(', ')}</Badge>
        ) : null}
        {!pr.titleOk ? <Badge tone="caution">title format</Badge> : null}
      </div>
    </article>
  )
}

export function PrCardList({ prs }: { prs: EnrichedPr[] }) {
  if (prs.length === 0) return <p className="p-3 text-center text-xs text-ink-3">No pull requests.</p>
  return (
    <div className="space-y-2 p-1">
      {prs.map((pr) => (
        <PrCard key={`${pr.repo}#${pr.number}`} pr={pr} />
      ))}
    </div>
  )
}

export function BranchCardList({ branches }: { branches: BranchInfo[] }) {
  if (branches.length === 0) return <p className="p-3 text-center text-xs text-ink-3">No branches.</p>
  return (
    <div className="space-y-1.5 p-1">
      {branches.map((b) => (
        <article
          key={`${b.repo}:${b.name}`}
          className="flex items-center gap-2 rounded-xl border border-line-2 bg-surface px-3 py-2 shadow-card"
        >
          <GitBranch className="size-3.5 shrink-0 text-ink-3" />
          <span className="min-w-0 flex-1 truncate font-mono text-xs">{b.name}</span>
          <span className="shrink-0 font-mono text-[10px] text-ink-3">{b.repo}</span>
        </article>
      ))}
    </div>
  )
}

export function SubtaskCardList({ subtasks }: { subtasks: EnrichedIssue[] }) {
  if (subtasks.length === 0) return <p className="p-3 text-center text-xs text-ink-3">No sub-tasks.</p>
  return (
    <div className="space-y-2 p-1">
      {subtasks.map((st) => (
        <article key={st.key} className="rounded-xl border border-line-2 bg-surface p-3 shadow-card">
          <header className="flex items-center gap-2">
            <IssueLink issueKey={st.key} className="text-xs font-semibold" />
            <span className="min-w-0 flex-1 truncate text-xs">{st.summary}</span>
            <Badge tone={statusCategoryTone(st.statusCategory)}>
              {st.status}
            </Badge>
          </header>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <Avatar githubId={st.developer?.githubId} name={st.assigneeName ?? 'Unassigned'} size="sm" />
              {st.assigneeName ?? <span className="text-caution">Unassigned</span>}
            </span>
            <span>started {formatDate(st.startedAt)}</span>
            <span>completed {formatDate(st.completedAt)}</span>
            <Badge>cycle {formatDays(st.cycleTimeDays)}</Badge>
          </div>
          {st.statusHistory.length > 0 ? (
            <details className="mt-2">
              <summary className="cursor-default text-[11px] text-ink-3 select-none hover:text-ink">
                Status history ({st.statusHistory.length})
              </summary>
              <ul className="mt-1.5 space-y-1 border-l border-line pl-3">
                {st.statusHistory.map((h, i) => (
                  <li key={i} className="text-[11px] text-ink-2">
                    <span className="tabular-nums text-ink-3">{formatDate(h.at)}</span> · {h.from || '—'} →{' '}
                    <span className="font-medium">{h.to}</span>
                    {h.by ? <span className="text-ink-3"> by {h.by}</span> : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </article>
      ))}
    </div>
  )
}

export function IssueCardList({ issues }: { issues: EnrichedIssue[] }) {
  if (issues.length === 0) return <p className="p-3 text-center text-xs text-ink-3">No issues.</p>
  return (
    <div className="space-y-1.5 p-1">
      {issues.map((issue) => (
        <article
          key={issue.key}
          className="flex items-center gap-2.5 rounded-xl border border-line-2 bg-surface px-3 py-2 shadow-card"
        >
          <IssueLink issueKey={issue.key} className="shrink-0 text-xs font-semibold" />
          <span className="min-w-0 flex-1 truncate text-xs">{issue.summary}</span>
          {issue.points != null ? <Badge>{issue.points} pts</Badge> : null}
          <Badge tone={statusCategoryTone(issue.statusCategory)}>
            {issue.status}
          </Badge>
          <ExternalLink className="size-3 shrink-0 text-ink-3" />
        </article>
      ))}
    </div>
  )
}
