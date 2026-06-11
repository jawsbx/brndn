const ISSUE_KEY_RE = /\b([A-Z][A-Z0-9_]+-\d+)\b/g

/** Pulls Jira issue keys (PROJ-123) out of branch names, PR titles, etc. */
export function extractIssueKeys(text: string): string[] {
  const upper = text.toUpperCase()
  const keys = new Set<string>()
  for (const match of upper.matchAll(ISSUE_KEY_RE)) keys.add(match[1])
  return [...keys]
}

/** PR title hygiene: "<KEY-123> <title>" */
export function prTitleWellFormed(title: string, projectKeys: string[]): boolean {
  const m = title.match(/^\s*([A-Z][A-Z0-9_]+)-\d+\b[:\s-]+\S/)
  if (!m) return false
  if (projectKeys.length === 0) return true
  return projectKeys.some((k) => k.toUpperCase() === m[1])
}

export function groupByIssueKey<T extends { issueKeys: string[] }>(items: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    for (const key of item.issueKeys) {
      const list = map.get(key)
      if (list) list.push(item)
      else map.set(key, [item])
    }
  }
  return map
}
