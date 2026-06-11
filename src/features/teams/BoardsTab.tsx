import { useState } from 'react'
import { Kanban, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/section'
import { getSettings } from '@/data/db'
import { searchBoards, type JiraBoard } from '@/api/jira'
import { alphaSort } from '@/lib/utils'
import type { Team, TeamBoard } from '@/types'

export function BoardsTab({
  team,
  onChange,
}: {
  team: Team
  onChange: (patch: Partial<Team>) => void
}) {
  const [projectKey, setProjectKey] = useState('')
  const [results, setResults] = useState<JiraBoard[] | null>(null)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sorted = alphaSort(team.boards, (b) => b.boardName)
  const existingIds = new Set(team.boards.map((b) => b.boardId))

  const doSearch = async () => {
    setBusy(true)
    setError(null)
    setResults(null)
    setPicked(new Set())
    try {
      const { jiraBaseUrl, jiraToken } = await getSettings()
      if (!jiraBaseUrl || !jiraToken) throw new Error('Add the Jira URL and token in Settings first.')
      setResults(
        await searchBoards({ baseUrl: jiraBaseUrl, token: jiraToken }, projectKey.trim().toUpperCase()),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const addPicked = () => {
    if (!results) return
    const additions: TeamBoard[] = results
      .filter((b) => picked.has(b.id))
      .map((b) => ({ boardId: b.id, boardName: b.name, projectKey: b.projectKey, type: b.type }))
    onChange({ boards: [...team.boards, ...additions.filter((a) => !existingIds.has(a.boardId))] })
    setPicked(new Set())
    setResults(null)
    setProjectKey('')
  }

  return (
    <div className="space-y-5 p-5">
      <div className="rounded-xl border border-line-2 bg-surface p-4 shadow-card">
        <div className="mb-3 text-xs font-semibold">Add boards</div>
        <div className="flex items-end gap-2">
          <Field label="Jira project key">
            <Input
              value={projectKey}
              onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
              placeholder="ABC"
              spellCheck={false}
              className="font-mono uppercase"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && projectKey.trim()) void doSearch()
              }}
            />
          </Field>
          <Button onClick={doSearch} disabled={!projectKey.trim() || busy}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
            Search
          </Button>
        </div>
        {error ? <p className="mt-2 text-[11px] text-negative">{error}</p> : null}
        {results ? (
          results.length === 0 ? (
            <p className="mt-3 text-[11px] text-ink-3">No boards found for that project.</p>
          ) : (
            <>
              <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto">
                {results.map((board) => {
                  const already = existingIds.has(board.id)
                  return (
                    <li key={board.id}>
                      <label
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 ${already ? 'opacity-45' : 'hover:bg-surface-2'}`}
                      >
                        <input
                          type="checkbox"
                          className="accent-(--color-accent)"
                          disabled={already}
                          checked={picked.has(board.id) || already}
                          onChange={(e) => {
                            const next = new Set(picked)
                            if (e.target.checked) next.add(board.id)
                            else next.delete(board.id)
                            setPicked(next)
                          }}
                        />
                        <span className="min-w-0 flex-1 truncate text-xs">{board.name}</span>
                        <Badge tone={board.type === 'scrum' ? 'accent' : 'violet'}>
                          {board.type}
                        </Badge>
                        {already ? <span className="text-[10px] text-ink-3">added</span> : null}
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
          icon={<Kanban />}
          title="No boards"
          message="Search a Jira project key above and attach its scrum or kanban boards. Board makeup decides the team's date-selection mode."
        />
      ) : (
        <ul className="space-y-1.5">
          {sorted.map((board) => (
            <li
              key={board.boardId}
              className="group flex items-center gap-3 rounded-xl border border-line-2 bg-surface px-3.5 py-2.5 shadow-card"
            >
              <Kanban className="size-4 shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1 truncate text-xs">{board.boardName}</span>
              <Badge>{board.projectKey}</Badge>
              <Badge tone={board.type === 'scrum' ? 'accent' : 'violet'}>{board.type}</Badge>
              <Button
                variant="ghost"
                size="sm"
                title="Remove board"
                className="opacity-0 transition-opacity group-hover:opacity-100"
                onClick={() =>
                  onChange({ boards: team.boards.filter((b) => b.boardId !== board.boardId) })
                }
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
