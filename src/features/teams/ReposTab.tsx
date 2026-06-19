import { useState } from 'react'
import { FolderGit2, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/section'
import { getSettings } from '@/data/db'
import { searchRepos, type RepoSearchResult } from '@/api/github'
import { errorMessage } from '@/lib/utils'
import type { Team } from '@/types'

export function ReposTab({
  team,
  onChange,
}: {
  team: Team
  onChange: (patch: Partial<Team>) => void
}) {
  const [org, setOrg] = useState('')
  const [appId, setAppId] = useState('')
  const [results, setResults] = useState<RepoSearchResult[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sorted = [...team.repos].sort((a, b) => a.localeCompare(b))
  const existing = new Set(team.repos)

  const doSearch = async () => {
    setBusy(true)
    setError(null)
    setResults(null)
    setPicked(new Set())
    try {
      const { githubToken } = await getSettings()
      if (!githubToken) throw new Error('Add a GitHub token in Settings first.')
      setResults(await searchRepos({ token: githubToken }, org.trim(), appId.trim()))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const addPicked = () => {
    onChange({ repos: [...new Set([...team.repos, ...picked])] })
    setPicked(new Set())
    setResults(null)
    setOrg('')
    setAppId('')
  }

  return (
    <div className="space-y-5 p-5">
      <div className="rounded-xl border border-line-2 bg-surface p-4 shadow-card">
        <div className="mb-3 text-xs font-semibold">Add repositories</div>
        <div className="flex items-end gap-2">
          <Field label="Organization">
            <Input
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="my-org"
              spellCheck={false}
            />
          </Field>
          <Field label="App ID (wildcard match)">
            <Input
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
              placeholder="app-id"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && org && appId) void doSearch()
              }}
            />
          </Field>
          <Button onClick={doSearch} disabled={!org.trim() || !appId.trim() || busy}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
            Search
          </Button>
        </div>
        <p className="mt-2 text-[11px] text-ink-3">
          Finds repos in <span className="font-mono">{org.trim() || 'org'}</span> with names
          matching <span className="font-mono">{appId.trim() || 'app-id'}-*</span>. Mix orgs and app
          ids freely — search again to add more.
        </p>
        {error ? <p className="mt-2 text-[11px] text-negative">{error}</p> : null}
        {results ? (
          results.length === 0 ? (
            <p className="mt-3 text-[11px] text-ink-3">No repositories matched.</p>
          ) : (
            <>
              <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto">
                {results.map((repo) => {
                  const already = existing.has(repo.fullName)
                  const checked = picked.has(repo.fullName)
                  return (
                    <li key={repo.fullName}>
                      <label
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 ${already ? 'opacity-45' : 'hover:bg-surface-2'}`}
                      >
                        <input
                          type="checkbox"
                          className="accent-(--color-accent)"
                          disabled={already}
                          checked={checked || already}
                          onChange={(e) => {
                            const next = new Set(picked)
                            if (e.target.checked) next.add(repo.fullName)
                            else next.delete(repo.fullName)
                            setPicked(next)
                          }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-xs">{repo.fullName}</span>
                          {repo.description ? (
                            <span className="block truncate text-[11px] text-ink-3">
                              {repo.description}
                            </span>
                          ) : null}
                        </span>
                        {already ? <span className="text-[10px] text-ink-3">added</span> : null}
                        {repo.archived ? (
                          <span className="text-[10px] text-caution">archived</span>
                        ) : null}
                      </label>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-3 flex justify-end">
                <Button variant="primary" size="sm" disabled={picked.size === 0} onClick={addPicked}>
                  <Plus className="size-3.5" /> Add {picked.size || ''} selected
                </Button>
              </div>
            </>
          )
        ) : null}
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 />}
          title="No repositories"
          message="Search above by organization and app id to attach this team's repos."
        />
      ) : (
        <ul className="space-y-1.5">
          {sorted.map((repo) => (
            <li
              key={repo}
              className="group flex items-center gap-3 rounded-xl border border-line-2 bg-surface px-3.5 py-2.5 shadow-card"
            >
              <FolderGit2 className="size-4 shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{repo}</span>
              <Button
                variant="ghost"
                size="sm"
                title="Remove repo"
                className="opacity-0 transition-opacity group-hover:opacity-100"
                onClick={() => onChange({ repos: team.repos.filter((r) => r !== repo) })}
              >
                <Trash2 className="size-3.5 text-negative" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
