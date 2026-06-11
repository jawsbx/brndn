// ── Teams ────────────────────────────────────────────────────────────────────

export interface Developer {
  id: string
  name: string
  email: string
  githubId: string
}

export type BoardType = 'scrum' | 'kanban'

export interface TeamBoard {
  boardId: number
  boardName: string
  projectKey: string
  type: BoardType
}

export interface Team {
  id: string
  name: string
  developers: Developer[]
  /** "org/repo" full names */
  repos: string[]
  boards: TeamBoard[]
  createdAt: string
  updatedAt: string
}

// ── Calendars (holidays & time off) ──────────────────────────────────────────

export interface Holiday {
  id: string
  /** ISO date (yyyy-MM-dd) */
  date: string
  name: string
}

export interface TimeOffEntry {
  id: string
  developerId: string
  /** ISO dates, inclusive */
  start: string
  end: string
  note?: string
}

export interface TeamCalendar {
  teamId: string
  holidays: Holiday[]
  timeOff: TimeOffEntry[]
}

// ── Selection ────────────────────────────────────────────────────────────────

export type SelectionMode = 'sprint' | 'sprint-range' | 'date-range'

export interface Selection {
  teamId: string
  mode: SelectionMode
  /** Stable cache key, e.g. "sprint:2026-S01", "dates:2026-01-01..2026-01-14" */
  rangeKey: string
  label: string
  startDate: string
  endDate: string
  /** Normalized sprint keys involved (sprint / sprint-range modes) */
  sprintKeys: string[]
}

// ── Jira (normalized) ────────────────────────────────────────────────────────

export type StatusCategory = 'new' | 'indeterminate' | 'done'

export interface StatusChange {
  at: string
  from: string
  to: string
  toCategory: StatusCategory
  by?: string
}

export interface JiraSprintInfo {
  id: number
  boardId: number
  name: string
  /** Pattern-extracted key like "2026-S01", null when the name doesn't match */
  normalized: string | null
  state: 'active' | 'closed' | 'future'
  startDate?: string
  endDate?: string
  completeDate?: string
}

export interface JiraIssue {
  key: string
  projectKey: string
  summary: string
  type: string
  isSubtask: boolean
  status: string
  statusCategory: StatusCategory
  assigneeEmail?: string
  assigneeName?: string
  points?: number
  created: string
  resolved?: string
  parentKey?: string
  subtaskKeys: string[]
  sprintIds: number[]
  /** SDLC Information = Yes — production-bound, highest audit priority */
  sdlc: boolean
  statusHistory: StatusChange[]
  /** First transition into an in-progress category */
  startedAt?: string
  /** Last transition into a done category */
  completedAt?: string
  /** Issue was already in the sprint before it started, having been in a previous sprint */
  carriedOver: boolean
  /** Added to the sprint after it started */
  addedLate: boolean
  /** True if the issue was unassigned when the sprint started (or while in To Do) */
  unassignedAtStart: boolean
  /** Sprint-field changelog entries, used to derive carried-over / added-late */
  sprintChanges: Array<{ at: string; added: number[]; removed: number[] }>
  /** Assignee changelog entries (null = unassigned) */
  assigneeChanges: Array<{ at: string; from: string | null; to: string | null }>
}

// ── GitHub (normalized) ──────────────────────────────────────────────────────

export interface BranchInfo {
  repo: string
  name: string
  issueKeys: string[]
}

export type ReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING'

export interface ReviewInfo {
  author: string
  state: ReviewState
  submittedAt: string
}

export type PrState = 'open' | 'merged' | 'closed'

export interface PullRequestInfo {
  repo: string
  number: number
  title: string
  url: string
  author: string
  state: PrState
  createdAt: string
  mergedAt?: string
  closedAt?: string
  mergedBy?: string
  baseRef: string
  headRef: string
  additions: number
  deletions: number
  /** Lines changed excluding test files */
  codeAdditions: number
  codeDeletions: number
  requestedReviewers: string[]
  reviews: ReviewInfo[]
  /** review comment counts per reviewer login */
  reviewComments: Record<string, number>
  issueKeys: string[]
  firstReviewAt?: string
  firstCommitAt?: string
  commitCount: number
}

// ── Snapshot (the cache unit) ────────────────────────────────────────────────

export interface Snapshot {
  /** `${teamId}::${rangeKey}` */
  id: string
  teamId: string
  mode: SelectionMode
  rangeKey: string
  label: string
  startDate: string
  endDate: string
  fetchedAt: string
  projectKeys: string[]
  sprints: JiraSprintInfo[]
  issues: JiraIssue[]
  subtasks: JiraIssue[]
  branches: BranchInfo[]
  prs: PullRequestInfo[]
}

// ── Settings ─────────────────────────────────────────────────────────────────

export interface AppSettings {
  jiraBaseUrl: string
  jiraToken: string
  githubToken: string
}

export const PR_SIZE_LARGE = 400
export const SUBTASK_CYCLE_FIELD_POINTS = 'customfield_10016'
