import { db, cachedSearch, getSettings } from '@/data/db'
import {
  fetchSprints,
  fetchStatusCategories,
  searchIssues,
  type JiraConfig,
} from '@/api/jira'
import { fetchBranches, fetchPullRequests, type GithubConfig } from '@/api/github'
import type { JiraIssue, JiraSprintInfo, Selection, Snapshot, Team } from '@/types'
import { mergeSprints, snapshotId, type SprintOption } from './selection'
import { ApiError } from '@/api/http'
import { escapeJqlString } from '@/api/jira'

export type ProgressFn = (status: string) => void

async function clients(): Promise<{ jira: JiraConfig; github: GithubConfig }> {
  const settings = await getSettings()
  if (!settings.jiraBaseUrl || !settings.jiraToken) {
    throw new ApiError('Jira is not configured — add the base URL and token in Settings.')
  }
  if (!settings.githubToken) {
    throw new ApiError('GitHub is not configured — add a token in Settings.')
  }
  return {
    jira: { baseUrl: settings.jiraBaseUrl, token: settings.jiraToken },
    github: { token: settings.githubToken },
  }
}

/** All sprints across the team's scrum boards (cached; force bypasses). */
export async function fetchTeamSprints(team: Team, force = false): Promise<JiraSprintInfo[]> {
  const key = `sprints:${team.id}:${team.boards.map((b) => b.boardId).join(',')}`
  if (force) await db.searchCache.delete(key)
  return cachedSearch(key, async () => {
    const { jira } = await clients()
    const scrumBoards = team.boards.filter((b) => b.type === 'scrum')
    const all: JiraSprintInfo[] = []
    for (const board of scrumBoards) {
      all.push(...(await fetchSprints(jira, board.boardId)))
    }
    return all
  })
}

export async function getSnapshot(selection: Selection): Promise<Snapshot | undefined> {
  return db.snapshots.get(snapshotId(selection))
}

/**
 * Cache-first entry point: returns the stored snapshot unless `force`,
 * otherwise performs the full Jira + GitHub fetch and persists the result.
 */
export async function loadSelection(
  team: Team,
  selection: Selection,
  force: boolean,
  onProgress: ProgressFn = () => {},
): Promise<Snapshot> {
  if (!force) {
    const cached = await getSnapshot(selection)
    if (cached) return cached
  }

  const { jira, github } = await clients()
  const projectKeys = [...new Set(team.boards.map((b) => b.projectKey))]

  onProgress('Loading Jira status metadata…')
  const statusCategories = await fetchStatusCategories(jira)

  // Resolve the sprints in play (sprint + sprint-range modes)
  let selectedSprints: SprintOption[] = []
  let allSprints: JiraSprintInfo[] = []
  if (selection.mode !== 'date-range') {
    onProgress('Resolving sprints…')
    allSprints = await fetchTeamSprints(team, force)
    const merged = mergeSprints(allSprints)
    selectedSprints = merged.filter((o) => selection.sprintKeys.includes(o.key))
    if (selectedSprints.length === 0) {
      throw new ApiError(`No sprints found matching ${selection.sprintKeys.join(', ')}.`)
    }
  }

  // ── Jira issues ────────────────────────────────────────────────────────────
  const issuesByKey = new Map<string, JiraIssue>()
  const collect = (batch: JiraIssue[]) => {
    for (const issue of batch) issuesByKey.set(issue.key, issue)
  }

  const sprintIds = selectedSprints.flatMap((o) => o.sprintIds)
  if (sprintIds.length > 0) {
    onProgress(`Fetching sprint issues (${selection.sprintKeys.join(', ')})…`)
    collect(
      await searchIssues(
        jira,
        `sprint in (${sprintIds.map(Number).filter(Number.isFinite).join(',')}) ORDER BY created ASC`,
        statusCategories,
        (n, total) => onProgress(`Fetching sprint issues… ${n}/${total}`),
      ),
    )
  }

  const kanbanKeys = [
    ...new Set(team.boards.filter((b) => b.type === 'kanban').map((b) => b.projectKey)),
  ]
  if (kanbanKeys.length > 0 || selection.mode === 'date-range') {
    const keys = selection.mode === 'date-range' ? projectKeys : kanbanKeys
    if (keys.length > 0) {
      const start = selection.startDate.slice(0, 10)
      const end = selection.endDate.slice(0, 10)
      onProgress(`Fetching issues for ${keys.join(', ')} (${start} → ${end})…`)
      collect(
        await searchIssues(
          jira,
          `project in (${keys.map((k) => `"${escapeJqlString(k)}"`).join(',')}) AND updated >= "${escapeJqlString(start)}" AND created <= "${escapeJqlString(end)}" ORDER BY created ASC`,
          statusCategories,
          (n, total) => onProgress(`Fetching board issues… ${n}/${total}`),
        ),
      )
    }
  }

  // Fetch sub-tasks referenced by stories but missing from the search results
  const missingSubKeys = [...issuesByKey.values()]
    .flatMap((i) => i.subtaskKeys)
    .filter((k) => !issuesByKey.has(k))
  if (missingSubKeys.length > 0) {
    onProgress(`Fetching ${missingSubKeys.length} sub-tasks…`)
    for (let i = 0; i < missingSubKeys.length; i += 100) {
      const chunk = missingSubKeys.slice(i, i + 100)
      collect(
        await searchIssues(jira, `key in (${chunk.map((k) => `"${escapeJqlString(k)}"`).join(',')})`, statusCategories),
      )
    }
  }

  const all = [...issuesByKey.values()]
  const storyKeys = new Set(all.filter((i) => !i.isSubtask).map((i) => i.key))
  const subtasks = all.filter((i) => i.isSubtask && i.parentKey && storyKeys.has(i.parentKey))
  const issues = all.filter((i) => !i.isSubtask)
  flagIssues(issues, selection, selectedSprints, allSprints)

  // ── GitHub ─────────────────────────────────────────────────────────────────
  const snapshot: Snapshot = {
    id: snapshotId(selection),
    teamId: team.id,
    mode: selection.mode,
    rangeKey: selection.rangeKey,
    label: selection.label,
    startDate: selection.startDate,
    endDate: selection.endDate,
    fetchedAt: new Date().toISOString(),
    projectKeys,
    sprints: selectedSprints.flatMap((o) =>
      allSprints.filter((s) => o.sprintIds.includes(s.id)),
    ),
    issues,
    subtasks,
    branches: [],
    prs: [],
  }

  for (const repo of team.repos) {
    onProgress(`Fetching branches — ${repo}…`)
    snapshot.branches.push(...(await fetchBranches(github, repo)))
    onProgress(`Fetching pull requests — ${repo}…`)
    snapshot.prs.push(
      ...(await fetchPullRequests(github, repo, selection.startDate, selection.endDate)),
    )
  }

  // Keep only branches/PRs that reference issues in this snapshot
  const knownKeys = new Set<string>([...issuesByKey.keys()])
  snapshot.branches = snapshot.branches.filter((b) => b.issueKeys.some((k) => knownKeys.has(k)))
  snapshot.prs = snapshot.prs.filter(
    (p) =>
      p.issueKeys.some((k) => knownKeys.has(k)) ||
      (p.createdAt >= selection.startDate && p.createdAt <= selection.endDate),
  )

  onProgress('Saving snapshot…')
  await db.snapshots.put(snapshot)
  return snapshot
}

/** Derives carried-over / added-late / unassigned-at-start per issue. */
function flagIssues(
  issues: JiraIssue[],
  selection: Selection,
  selectedSprints: SprintOption[],
  allSprints: JiraSprintInfo[],
): void {
  const selectedIds = new Set(selectedSprints.flatMap((o) => o.sprintIds))
  const sprintById = new Map(allSprints.map((s) => [s.id, s]))
  const GRACE_MS = 1000 * 60 * 60 * 12 // half-day grace after sprint start

  for (const issue of issues) {
    if (selection.mode === 'date-range' || selectedIds.size === 0) {
      issue.unassignedAtStart = issue.statusCategory === 'new' && !issue.assigneeEmail
      continue
    }
    const inSelected = issue.sprintIds.filter((id) => selectedIds.has(id))
    const sprintStart = inSelected
      .map((id) => sprintById.get(id)?.startDate)
      .filter((d): d is string => Boolean(d))
      .sort()[0]
    if (!sprintStart) continue
    const startMs = new Date(sprintStart).getTime()

    // Carried over: previously sat in a different sprint that began earlier
    issue.carriedOver =
      issue.sprintIds.some((id) => {
        if (selectedIds.has(id)) return false
        const other = sprintById.get(id)
        return other?.startDate != null && new Date(other.startDate).getTime() < startMs
      }) ||
      issue.sprintChanges.some(
        (c) => c.removed.some((id) => !selectedIds.has(id)) && new Date(c.at).getTime() < startMs,
      )

    // Added late: joined the sprint after it started
    const addedAt = issue.sprintChanges
      .filter((c) => c.added.some((id) => selectedIds.has(id)))
      .map((c) => c.at)
      .sort()[0]
    issue.addedLate = addedAt
      ? new Date(addedAt).getTime() > startMs + GRACE_MS
      : new Date(issue.created).getTime() > startMs + GRACE_MS

    // Unassigned at sprint start: replay assignee changelog to that instant
    const changes = [...issue.assigneeChanges].sort((a, b) => a.at.localeCompare(b.at))
    let assigneeAtStart: string | null
    if (changes.length === 0) {
      assigneeAtStart = issue.assigneeName ?? null
    } else {
      const before = changes.filter((c) => c.at <= sprintStart)
      assigneeAtStart =
        before.length > 0 ? before[before.length - 1].to : changes[0].from
    }
    issue.unassignedAtStart = assigneeAtStart == null
  }
}
