import { httpJson } from './http'
import type { JiraIssue, JiraSprintInfo, StatusCategory, StatusChange } from '@/types'

export interface JiraConfig {
  baseUrl: string
  token: string
}

function base(cfg: JiraConfig): string {
  const cleaned = cfg.baseUrl.replace(/\/+$/, '')
  try {
    const parsed = new URL(cleaned)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Unsupported protocol: ${parsed.protocol}`)
    }
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`
  } catch {
    throw new Error(
      'Invalid Jira base URL — expected an http(s) URL like https://jira.example.com',
    )
  }
}

function get<T>(cfg: JiraConfig, path: string): Promise<T> {
  return httpJson<T>(`${base(cfg)}${path}`, { token: cfg.token })
}

// ── Validation ───────────────────────────────────────────────────────────────

export async function validateJira(cfg: JiraConfig): Promise<{ displayName: string }> {
  const me = await get<{ displayName?: string; name?: string }>(cfg, '/rest/api/2/myself')
  return { displayName: me.displayName ?? me.name ?? 'unknown user' }
}

// ── Boards & sprints ─────────────────────────────────────────────────────────

interface Paged<T> {
  values: T[]
  isLast?: boolean
  startAt: number
  maxResults: number
  total?: number
}

async function pageAll<T>(cfg: JiraConfig, path: string): Promise<T[]> {
  const out: T[] = []
  let startAt = 0
  for (;;) {
    const sep = path.includes('?') ? '&' : '?'
    const page = await get<Paged<T>>(cfg, `${path}${sep}startAt=${startAt}&maxResults=50`)
    out.push(...page.values)
    startAt += page.values.length
    const done =
      page.isLast === true ||
      page.values.length === 0 ||
      (page.total != null && startAt >= page.total)
    if (done) return out
  }
}

export interface JiraBoard {
  id: number
  name: string
  type: 'scrum' | 'kanban'
  projectKey: string
}

export async function searchBoards(cfg: JiraConfig, projectKey: string): Promise<JiraBoard[]> {
  const raw = await pageAll<{
    id: number
    name: string
    type: string
    location?: { projectKey?: string }
  }>(cfg, `/rest/agile/1.0/board?projectKeyOrId=${encodeURIComponent(projectKey)}`)
  return raw
    .filter((b) => b.type === 'scrum' || b.type === 'kanban')
    .map((b) => ({
      id: b.id,
      name: b.name,
      type: b.type as 'scrum' | 'kanban',
      projectKey: b.location?.projectKey ?? projectKey.toUpperCase(),
    }))
}

/** Extracts the shared sprint key, e.g. "ABC 2026-S01" or "ABC Sprint 2026-S01" → "2026-S01" */
export function normalizeSprintName(name: string): string | null {
  const match = name.match(/(\d{4})[-\s]?S(\d{1,2})/i)
  if (!match) return null
  return `${match[1]}-S${match[2].padStart(2, '0')}`
}

export async function fetchSprints(cfg: JiraConfig, boardId: number): Promise<JiraSprintInfo[]> {
  const raw = await pageAll<{
    id: number
    name: string
    state: 'active' | 'closed' | 'future'
    startDate?: string
    endDate?: string
    completeDate?: string
    originBoardId?: number
  }>(cfg, `/rest/agile/1.0/board/${boardId}/sprint?state=active,closed,future`)
  return raw.map((s) => ({
    id: s.id,
    boardId,
    name: s.name,
    normalized: normalizeSprintName(s.name),
    state: s.state,
    startDate: s.startDate,
    endDate: s.endDate,
    completeDate: s.completeDate,
  }))
}

// ── Status category map (one call, reused for changelog parsing) ─────────────

export async function fetchStatusCategories(cfg: JiraConfig): Promise<Map<string, StatusCategory>> {
  const statuses = await get<Array<{ name: string; statusCategory?: { key: string } }>>(
    cfg,
    '/rest/api/2/status',
  )
  const map = new Map<string, StatusCategory>()
  for (const s of statuses) {
    const key = s.statusCategory?.key
    map.set(s.name.toLowerCase(), key === 'done' ? 'done' : key === 'indeterminate' ? 'indeterminate' : 'new')
  }
  return map
}

// ── Issue search ─────────────────────────────────────────────────────────────

interface RawIssue {
  key: string
  fields: Record<string, unknown> & {
    summary?: string
    issuetype?: { name?: string; subtask?: boolean }
    status?: { name?: string; statusCategory?: { key?: string } }
    assignee?: { emailAddress?: string; displayName?: string } | null
    created?: string
    resolutiondate?: string | null
    parent?: { key?: string }
    subtasks?: Array<{ key: string }>
    project?: { key?: string }
  }
  changelog?: {
    histories?: Array<{
      created: string
      author?: { displayName?: string }
      items?: Array<{
        field: string
        from?: string | null
        fromString?: string | null
        to?: string | null
        toString?: string | null
      }>
    }>
  }
}

interface SearchResponse {
  issues: RawIssue[]
  total: number
  startAt: number
  maxResults: number
  names?: Record<string, string>
}

export interface JiraFieldIds {
  storyPoints?: string
  sdlc?: string
  sprint?: string
}

/** Finds custom field ids by display name from the search response `names` expansion. */
function detectFields(names: Record<string, string>): JiraFieldIds {
  const ids: JiraFieldIds = {}
  for (const [id, label] of Object.entries(names)) {
    const l = label.toLowerCase()
    if (!ids.storyPoints && (l === 'story points' || l === 'story point estimate')) ids.storyPoints = id
    if (!ids.sdlc && l.includes('sdlc')) ids.sdlc = id
    if (!ids.sprint && l === 'sprint') ids.sprint = id
  }
  return ids
}

function parseSprintIds(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const ids: number[] = []
  for (const entry of value) {
    if (typeof entry === 'object' && entry !== null && 'id' in entry) {
      ids.push(Number((entry as { id: unknown }).id))
    } else if (typeof entry === 'string') {
      const m = entry.match(/\bid=(\d+)/)
      if (m) ids.push(Number(m[1]))
    }
  }
  return ids.filter((n) => Number.isFinite(n))
}

function parseIdList(value: string | null | undefined): number[] {
  if (!value) return []
  return value
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
}

function categoryOf(key: string | undefined): StatusCategory {
  return key === 'done' ? 'done' : key === 'indeterminate' ? 'indeterminate' : 'new'
}

function normalizeIssue(
  raw: RawIssue,
  fieldIds: JiraFieldIds,
  statusCategories: Map<string, StatusCategory>,
): JiraIssue {
  const f = raw.fields
  const statusHistory: StatusChange[] = []
  const sprintChanges: JiraIssue['sprintChanges'] = []
  const assigneeChanges: JiraIssue['assigneeChanges'] = []

  for (const h of raw.changelog?.histories ?? []) {
    for (const item of h.items ?? []) {
      if (item.field === 'status') {
        statusHistory.push({
          at: h.created,
          from: item.fromString ?? '',
          to: item.toString ?? '',
          toCategory: statusCategories.get((item.toString ?? '').toLowerCase()) ?? 'new',
          by: h.author?.displayName,
        })
      } else if (item.field === 'Sprint') {
        const from = parseIdList(item.from)
        const to = parseIdList(item.to)
        sprintChanges.push({
          at: h.created,
          added: to.filter((id) => !from.includes(id)),
          removed: from.filter((id) => !to.includes(id)),
        })
      } else if (item.field === 'assignee') {
        assigneeChanges.push({
          at: h.created,
          from: item.fromString ?? null,
          to: item.toString ?? null,
        })
      }
    }
  }
  statusHistory.sort((a, b) => a.at.localeCompare(b.at))

  const startedAt = statusHistory.find((s) => s.toCategory === 'indeterminate')?.at
  const doneChanges = statusHistory.filter((s) => s.toCategory === 'done')
  const currentCategory = categoryOf(f.status?.statusCategory?.key)
  const completedAt =
    currentCategory === 'done'
      ? (doneChanges[doneChanges.length - 1]?.at ?? f.resolutiondate ?? undefined)
      : undefined

  const points = fieldIds.storyPoints ? Number(f[fieldIds.storyPoints]) : NaN
  const sdlcRaw = fieldIds.sdlc ? f[fieldIds.sdlc] : undefined
  const sdlcText =
    typeof sdlcRaw === 'object' && sdlcRaw !== null && 'value' in sdlcRaw
      ? String((sdlcRaw as { value: unknown }).value)
      : String(sdlcRaw ?? '')

  return {
    key: raw.key,
    projectKey: f.project?.key ?? raw.key.split('-')[0],
    summary: f.summary ?? '',
    type: f.issuetype?.name ?? 'Unknown',
    isSubtask: f.issuetype?.subtask ?? false,
    status: f.status?.name ?? 'Unknown',
    statusCategory: currentCategory,
    assigneeEmail: f.assignee?.emailAddress?.toLowerCase(),
    assigneeName: f.assignee?.displayName,
    points: Number.isFinite(points) ? points : undefined,
    created: f.created ?? '',
    resolved: f.resolutiondate ?? undefined,
    parentKey: f.parent?.key,
    subtaskKeys: (f.subtasks ?? []).map((s) => s.key),
    sprintIds: fieldIds.sprint ? parseSprintIds(f[fieldIds.sprint]) : [],
    sdlc: /^(yes|true)$/i.test(sdlcText.trim()),
    statusHistory,
    startedAt,
    completedAt,
    carriedOver: false,
    addedLate: false,
    unassignedAtStart: false,
    sprintChanges,
    assigneeChanges,
  }
}

/** Runs a JQL search with changelog expansion, fully paginated and normalized. */
export async function searchIssues(
  cfg: JiraConfig,
  jql: string,
  statusCategories: Map<string, StatusCategory>,
  onProgress?: (fetched: number, total: number) => void,
): Promise<JiraIssue[]> {
  const issues: JiraIssue[] = []
  let fieldIds: JiraFieldIds | null = null
  let startAt = 0
  for (;;) {
    const expand = startAt === 0 ? 'changelog,names' : 'changelog'
    const page = await httpJson<SearchResponse>(`${base(cfg)}/rest/api/2/search`, {
      method: 'POST',
      token: cfg.token,
      body: JSON.stringify({ jql, startAt, maxResults: 100, fields: ['*all'], expand: [expand] }),
    })
    if (!fieldIds) fieldIds = detectFields(page.names ?? {})
    for (const raw of page.issues) issues.push(normalizeIssue(raw, fieldIds, statusCategories))
    startAt += page.issues.length
    onProgress?.(startAt, page.total)
    if (page.issues.length === 0 || startAt >= page.total) return issues
  }
}

/** Escapes a value for safe interpolation inside a JQL quoted string. */
export function escapeJqlString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export function issueUrl(baseUrl: string, key: string): string {
  const cleaned = baseUrl.replace(/\/+$/, '')
  const safeKey = encodeURIComponent(key)
  return `${cleaned}/browse/${safeKey}`
}
