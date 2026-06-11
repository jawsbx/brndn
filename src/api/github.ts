import { httpJson, ApiError } from './http'
import type { BranchInfo, PullRequestInfo, ReviewState } from '@/types'
import { extractIssueKeys } from '@/metrics/linker'

const REST = 'https://api.github.com'
const GRAPHQL = 'https://api.github.com/graphql'

export interface GithubConfig {
  token: string
}

// ── Validation ───────────────────────────────────────────────────────────────

export async function validateGithub(cfg: GithubConfig): Promise<{ login: string }> {
  const user = await httpJson<{ login: string }>(`${REST}/user`, { token: cfg.token })
  return { login: user.login }
}

// ── Repo search (org + app-id wildcard) ──────────────────────────────────────

export interface RepoSearchResult {
  fullName: string
  description: string | null
  archived: boolean
}

/** Searches `org/appId-*` — repos in the org whose name contains the app id. */
export async function searchRepos(
  cfg: GithubConfig,
  org: string,
  appId: string,
): Promise<RepoSearchResult[]> {
  const q = `org:${org} ${appId} in:name fork:true`
  const res = await httpJson<{
    items: Array<{ full_name: string; description: string | null; archived: boolean }>
  }>(`${REST}/search/repositories?q=${encodeURIComponent(q)}&per_page=100`, { token: cfg.token })
  return res.items
    .filter((r) => r.full_name.toLowerCase().includes(appId.toLowerCase()))
    .map((r) => ({ fullName: r.full_name, description: r.description, archived: r.archived }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
}

// ── Branches (REST, paginated; filtered to issue-key branches) ───────────────

export async function fetchBranches(cfg: GithubConfig, repo: string): Promise<BranchInfo[]> {
  const out: BranchInfo[] = []
  for (let page = 1; page <= 10; page++) {
    const batch = await httpJson<Array<{ name: string }>>(
      `${REST}/repos/${repo}/branches?per_page=100&page=${page}`,
      { token: cfg.token },
    )
    for (const b of batch) {
      const issueKeys = extractIssueKeys(b.name)
      if (issueKeys.length > 0) out.push({ repo, name: b.name, issueKeys })
    }
    if (batch.length < 100) break
  }
  return out
}

// ── Pull requests (GraphQL — one paginated query per repo) ──────────────────

const PR_QUERY = `
query($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(first: 25, after: $cursor, orderBy: {field: CREATED_AT, direction: DESC}, states: [OPEN, MERGED, CLOSED]) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title url state createdAt mergedAt closedAt
        author { login }
        mergedBy { login }
        baseRefName headRefName
        additions deletions
        commits(first: 1) { totalCount nodes { commit { committedDate } } }
        files(first: 100) { nodes { path additions deletions } }
        reviewRequests(first: 15) {
          nodes { requestedReviewer { ... on User { login } ... on Team { name } } }
        }
        reviews(first: 50) {
          nodes { author { login } state submittedAt comments { totalCount } }
        }
      }
    }
  }
}`

interface GqlPrNode {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'MERGED' | 'CLOSED'
  createdAt: string
  mergedAt: string | null
  closedAt: string | null
  author: { login: string } | null
  mergedBy: { login: string } | null
  baseRefName: string
  headRefName: string
  additions: number
  deletions: number
  commits: { totalCount: number; nodes: Array<{ commit: { committedDate: string } }> }
  files: { nodes: Array<{ path: string; additions: number; deletions: number }> } | null
  reviewRequests: { nodes: Array<{ requestedReviewer: { login?: string; name?: string } | null }> }
  reviews: {
    nodes: Array<{
      author: { login: string } | null
      state: ReviewState
      submittedAt: string | null
      comments: { totalCount: number }
    }>
  }
}

export const TEST_PATH_RE =
  /(^|\/)(tests?|__tests__|__mocks__|spec|cypress|e2e)(\/|$)|\.(test|spec|stories)\.[jt]sx?$|_test\.(go|py|rb|java|kt|cs)$|Tests?\.(java|kt|cs|swift)$|\.snap$/i

function normalizePr(repo: string, node: GqlPrNode): PullRequestInfo {
  let codeAdditions = 0
  let codeDeletions = 0
  for (const file of node.files?.nodes ?? []) {
    if (!TEST_PATH_RE.test(file.path)) {
      codeAdditions += file.additions
      codeDeletions += file.deletions
    }
  }
  const reviews = node.reviews.nodes
    .filter((r) => r.author?.login && r.submittedAt)
    .map((r) => ({ author: r.author!.login, state: r.state, submittedAt: r.submittedAt! }))
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))

  const reviewComments: Record<string, number> = {}
  for (const r of node.reviews.nodes) {
    const login = r.author?.login
    if (login) reviewComments[login] = (reviewComments[login] ?? 0) + r.comments.totalCount
  }

  const author = node.author?.login ?? 'unknown'
  const firstReview = reviews.find((r) => r.author !== author)

  return {
    repo,
    number: node.number,
    title: node.title,
    url: node.url,
    author,
    state: node.state === 'MERGED' ? 'merged' : node.state === 'OPEN' ? 'open' : 'closed',
    createdAt: node.createdAt,
    mergedAt: node.mergedAt ?? undefined,
    closedAt: node.closedAt ?? undefined,
    mergedBy: node.mergedBy?.login,
    baseRef: node.baseRefName,
    headRef: node.headRefName,
    additions: node.additions,
    deletions: node.deletions,
    codeAdditions,
    codeDeletions,
    requestedReviewers: node.reviewRequests.nodes
      .map((n) => n.requestedReviewer?.login ?? n.requestedReviewer?.name)
      .filter((x): x is string => Boolean(x)),
    reviews,
    reviewComments,
    issueKeys: extractIssueKeys(`${node.title} ${node.headRefName}`),
    firstReviewAt: firstReview?.submittedAt,
    firstCommitAt: node.commits.nodes[0]?.commit.committedDate,
    commitCount: node.commits.totalCount,
  }
}

async function graphql<T>(cfg: GithubConfig, query: string, variables: object): Promise<T> {
  const res = await httpJson<{ data?: T; errors?: Array<{ message: string }> }>(GRAPHQL, {
    method: 'POST',
    token: cfg.token,
    body: JSON.stringify({ query, variables }),
  })
  if (res.errors?.length) {
    throw new ApiError(`GitHub GraphQL: ${res.errors.map((e) => e.message).join('; ')}`, undefined, GRAPHQL)
  }
  if (!res.data) throw new ApiError('GitHub GraphQL returned no data', undefined, GRAPHQL)
  return res.data
}

/**
 * Fetches PRs for a repo whose lifecycle overlaps the window.
 * Pages newest-first and stops once PRs are older than `sinceIso` minus a
 * grace period (PRs opened before the window but merged within it).
 */
export async function fetchPullRequests(
  cfg: GithubConfig,
  repo: string,
  sinceIso: string,
  untilIso: string,
): Promise<PullRequestInfo[]> {
  const [owner, name] = repo.split('/')
  const graceMs = 1000 * 60 * 60 * 24 * 45
  const cutoff = new Date(new Date(sinceIso).getTime() - graceMs).toISOString()
  const out: PullRequestInfo[] = []
  let cursor: string | null = null

  for (let page = 0; page < 40; page++) {
    const data: {
      repository: {
        pullRequests: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: GqlPrNode[] }
      } | null
    } = await graphql(cfg, PR_QUERY, { owner, name, cursor })
    const conn = data.repository?.pullRequests
    if (!conn) break

    for (const node of conn.nodes) {
      const overlaps =
        (node.createdAt >= sinceIso && node.createdAt <= untilIso) ||
        (node.mergedAt != null && node.mergedAt >= sinceIso && node.mergedAt <= untilIso) ||
        (node.state === 'OPEN' && node.createdAt <= untilIso)
      if (overlaps) out.push(normalizePr(repo, node))
    }

    const oldest = conn.nodes[conn.nodes.length - 1]
    if (!conn.pageInfo.hasNextPage || (oldest && oldest.createdAt < cutoff)) break
    cursor = conn.pageInfo.endCursor
  }
  return out
}
