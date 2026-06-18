import { useEffect, useMemo, useState } from 'react'
import { CalendarRange, ChevronDown, Loader2, RefreshCw } from 'lucide-react'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover } from '@/components/ui/popover'
import { useAppStore } from '@/data/appStore'
import {
  dateRangeSelection,
  mergeSprints,
  sprintRangeSelection,
  sprintSelection,
  teamMode,
  type SprintOption,
} from '@/sync/selection'
import { fetchTeamSprints, getSnapshot, loadSelection } from '@/sync/syncEngine'
import { isoDate } from '@/lib/utils'
import type { Selection, Team } from '@/types'

/**
 * Picks the date window for the current team. Sprint pickers populate from the
 * cached sprint list; the refresh button is the only path that re-fetches a
 * selection from the APIs.
 */
export function SelectionControls({ team }: { team: Team }) {
  const mode = teamMode(team)
  const selection = useAppStore((s) => s.selection)
  const setSelection = useAppStore((s) => s.setSelection)
  const syncing = useAppStore((s) => s.syncing)
  const setSync = useAppStore((s) => s.setSync)

  const [sprintOptions, setSprintOptions] = useState<SprintOption[] | null>(null)
  const [sprintError, setSprintError] = useState<string | null>(null)

  useEffect(() => {
    setSprintOptions(null)
    setSprintError(null)
    if (!mode || mode === 'date-range') return
    let cancelled = false
    fetchTeamSprints(team)
      .then((sprints) => {
        if (!cancelled) setSprintOptions(mergeSprints(sprints))
      })
      .catch((e) => {
        if (!cancelled) setSprintError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team.id, mode, team.boards.map((b) => b.boardId).join(',')])

  const apply = async (next: Selection, force: boolean) => {
    setSelection(next)
    setSync(true, force ? 'Refreshing from APIs…' : 'Loading…')
    try {
      // Cache-first: only hits the network when no snapshot exists (or forced)
      await loadSelection(team, next, force, (status) => setSync(true, status))
      setSync(false)
    } catch (e) {
      setSync(false, null, e instanceof Error ? e.message : String(e))
    }
  }

  const refresh = async () => {
    if (!selection) return
    if (mode && mode !== 'date-range') {
      try {
        setSync(true, 'Refreshing sprint list…')
        setSprintOptions(mergeSprints(await fetchTeamSprints(team, true)))
      } catch (e) {
        console.warn('Sprint list refresh failed:', e)
        setSprintError(e instanceof Error ? e.message : String(e))
      }
    }
    await apply(selection, true)
  }

  if (!mode) {
    return (
      <span className="text-xs text-ink-3">
        Add Jira boards to this team to select a review window.
      </span>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {mode === 'sprint' ? (
        <SprintPicker
          options={sprintOptions}
          error={sprintError}
          selection={selection}
          onPick={(opt) => void apply(sprintSelection(team, opt), false)}
        />
      ) : mode === 'sprint-range' ? (
        <SprintRangePicker
          options={sprintOptions}
          error={sprintError}
          selection={selection}
          onPick={(opts) => void apply(sprintRangeSelection(team, opts), false)}
        />
      ) : (
        <DateRangePicker
          selection={selection}
          onPick={(start, end) => void apply(dateRangeSelection(team, start, end), false)}
        />
      )}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => void refresh()}
        disabled={!selection || syncing}
        title="Refresh this selection from Jira and GitHub"
      >
        {syncing ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <RefreshCw className="size-3.5" />
        )}
        Refresh
      </Button>
    </div>
  )
}

function useYears(options: SprintOption[] | null): string[] {
  return useMemo(() => {
    const years = [...new Set((options ?? []).map((o) => o.year))]
    years.sort((a, b) => b.localeCompare(a))
    return years
  }, [options])
}

function SprintPicker({
  options,
  error,
  selection,
  onPick,
}: {
  options: SprintOption[] | null
  error: string | null
  selection: Selection | null
  onPick: (option: SprintOption) => void
}) {
  const years = useYears(options)
  const [year, setYear] = useState<string | undefined>()
  const effectiveYear = year ?? years[0]
  const inYear = (options ?? []).filter((o) => o.year === effectiveYear)
  const current = selection?.sprintKeys[0]

  if (error) return <span className="max-w-md truncate text-xs text-negative" title={error}>{error}</span>
  if (!options) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-3">
        <Loader2 className="size-3 animate-spin" /> Loading sprints…
      </span>
    )
  }
  if (options.length === 0) {
    return (
      <span className="text-xs text-ink-3">
        No sprints matching the “YYYY-S##” pattern were found on this team's boards.
      </span>
    )
  }
  return (
    <>
      <Select
        value={effectiveYear}
        onValueChange={setYear}
        options={years.map((y) => ({ value: y, label: y }))}
        className="w-22"
      />
      <Select
        value={current && current.startsWith(effectiveYear) ? current : undefined}
        onValueChange={(key) => {
          const opt = options.find((o) => o.key === key)
          if (opt) onPick(opt)
        }}
        placeholder="Select sprint"
        options={inYear.map((o) => ({
          value: o.key,
          label: o.key,
          hint: `${o.startDate.slice(0, 10)} → ${o.endDate.slice(0, 10)}${o.state === 'active' ? ' · active' : ''}`,
        }))}
        className="w-44"
      />
    </>
  )
}

function SprintRangePicker({
  options,
  error,
  selection,
  onPick,
}: {
  options: SprintOption[] | null
  error: string | null
  selection: Selection | null
  onPick: (options: SprintOption[]) => void
}) {
  const years = useYears(options)
  const [year, setYear] = useState<string | undefined>()
  const [picked, setPicked] = useState<Set<string>>(new Set(selection?.sprintKeys ?? []))
  const effectiveYear = year ?? years[0]
  const inYear = (options ?? []).filter((o) => o.year === effectiveYear)

  if (error) return <span className="max-w-md truncate text-xs text-negative" title={error}>{error}</span>
  if (!options) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-3">
        <Loader2 className="size-3 animate-spin" /> Loading sprints…
      </span>
    )
  }
  if (options.length === 0) {
    return (
      <span className="text-xs text-ink-3">
        No sprints matching the “YYYY-S##” pattern were found on this team's boards.
      </span>
    )
  }
  return (
    <>
      <Select
        value={effectiveYear}
        onValueChange={setYear}
        options={years.map((y) => ({ value: y, label: y }))}
        className="w-22"
      />
      <Popover
        width="w-72"
        trigger={
          <button
            type="button"
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-[13px] font-medium shadow-card outline-none select-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <CalendarRange className="size-3.5 text-ink-3" />
            {selection && selection.mode === 'sprint-range'
              ? selection.label
              : 'Select sprints'}
            <ChevronDown className="size-3.5 text-ink-3" />
          </button>
        }
      >
        <div className="p-1">
          <p className="px-1.5 pb-2 text-[11px] text-ink-3">
            Pick one or more sprints — kanban boards align to the combined date window.
          </p>
          <ul className="max-h-64 space-y-0.5 overflow-y-auto">
            {inYear.map((o) => (
              <li key={o.key}>
                <label className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                  <input
                    type="checkbox"
                    className="accent-(--color-accent)"
                    checked={picked.has(o.key)}
                    onChange={(e) => {
                      const next = new Set(picked)
                      if (e.target.checked) next.add(o.key)
                      else next.delete(o.key)
                      setPicked(next)
                    }}
                  />
                  <span className="flex-1 text-xs font-medium">{o.key}</span>
                  <span className="text-[10px] text-ink-3">
                    {o.startDate.slice(5, 10)} → {o.endDate.slice(5, 10)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex justify-end border-t border-line-2 pt-2">
            <Button
              variant="primary"
              size="sm"
              disabled={picked.size === 0}
              onClick={() => onPick(options.filter((o) => picked.has(o.key)))}
            >
              Apply {picked.size || ''} sprint{picked.size === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      </Popover>
    </>
  )
}

function DateRangePicker({
  selection,
  onPick,
}: {
  selection: Selection | null
  onPick: (start: string, end: string) => void
}) {
  const today = new Date()
  const twoWeeksAgo = new Date(today.getTime() - 13 * 86_400_000)
  const [start, setStart] = useState(selection?.startDate.slice(0, 10) ?? isoDate(twoWeeksAgo))
  const [end, setEnd] = useState(selection?.endDate.slice(0, 10) ?? isoDate(today))
  const valid = Boolean(start && end && start <= end)
  return (
    <>
      <Input
        type="date"
        value={start}
        onChange={(e) => setStart(e.target.value)}
        className="w-36"
      />
      <span className="text-xs text-ink-3">→</span>
      <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="w-36" />
      <Button size="sm" variant="secondary" disabled={!valid} onClick={() => onPick(start, end)}>
        Apply
      </Button>
    </>
  )
}

/** Reactively resolves the current snapshot for the active selection. */
export function useCurrentSnapshot() {
  const selection = useAppStore((s) => s.selection)
  const syncing = useAppStore((s) => s.syncing)
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof getSnapshot>>>()
  useEffect(() => {
    let cancelled = false
    if (!selection) {
      setSnapshot(undefined)
      return
    }
    getSnapshot(selection).then(
      (s) => { if (!cancelled) setSnapshot(s) },
      (err) => { console.error('Failed to load snapshot from cache:', err) },
    )
    return () => {
      cancelled = true
    }
  }, [selection, syncing])
  return snapshot
}
