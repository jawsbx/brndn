import Dexie, { type EntityTable } from 'dexie'
import type { AppSettings, Snapshot, Team, TeamCalendar } from '@/types'

interface ConfigRow {
  id: string
  value: AppSettings
}

interface SearchCacheRow {
  key: string
  fetchedAt: string
  value: unknown
}

export const db = new Dexie('brndn') as Dexie & {
  config: EntityTable<ConfigRow, 'id'>
  teams: EntityTable<Team, 'id'>
  calendars: EntityTable<TeamCalendar, 'teamId'>
  snapshots: EntityTable<Snapshot, 'id'>
  searchCache: EntityTable<SearchCacheRow, 'key'>
}

db.version(1).stores({
  config: 'id',
  teams: 'id, name',
  calendars: 'teamId',
  snapshots: 'id, teamId, [teamId+mode], fetchedAt',
  searchCache: 'key, fetchedAt',
})

export const DEFAULT_SETTINGS: AppSettings = {
  jiraBaseUrl: '',
  jiraToken: '',
  githubToken: '',
}

export async function getSettings(): Promise<AppSettings> {
  const row = await db.config.get('settings')
  return { ...DEFAULT_SETTINGS, ...row?.value }
}

export async function saveSettings(value: AppSettings): Promise<void> {
  await db.config.put({ id: 'settings', value })
}

/** Wipes every cached API artifact but preserves teams, calendars, and settings. */
export async function clearAllCachedData(): Promise<void> {
  await Promise.all([db.snapshots.clear(), db.searchCache.clear()])
}

const SEARCH_CACHE_TTL_MS = 1000 * 60 * 60 * 24 // 24h for repo/board search results

export async function cachedSearch<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const hit = await db.searchCache.get(key)
  if (hit && Date.now() - new Date(hit.fetchedAt).getTime() < SEARCH_CACHE_TTL_MS) {
    return hit.value as T
  }
  const value = await fetcher()
  await db.searchCache.put({ key, fetchedAt: new Date().toISOString(), value })
  return value
}
