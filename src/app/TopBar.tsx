import { useLiveQuery } from 'dexie-react-hooks'
import { Flame, Settings, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Segmented } from '@/components/ui/tabs'
import { useAppStore, type MainTab } from '@/data/appStore'
import { db } from '@/data/db'
import { alphaSort } from '@/lib/utils'
import { SelectionControls } from '@/features/selection/SelectionControls'

const MAIN_TABS: Array<{ value: MainTab; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'stories', label: 'Stories' },
  { value: 'developers', label: 'Developers' },
  { value: 'pulls', label: 'Pull Requests' },
  { value: 'trends', label: 'Trends' },
]

export function TopBar() {
  const teams = useLiveQuery(() => db.teams.toArray(), [], [])
  const selectedTeamId = useAppStore((s) => s.selectedTeamId)
  const setSelectedTeamId = useAppStore((s) => s.setSelectedTeamId)
  const activeTab = useAppStore((s) => s.activeTab)
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen)
  const setTeamsOpen = useAppStore((s) => s.setTeamsOpen)
  const syncStatus = useAppStore((s) => s.syncStatus)
  const syncError = useAppStore((s) => s.syncError)

  const team = teams.find((t) => t.id === selectedTeamId)
  const sorted = alphaSort(teams, (t) => t.name || '~')

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-overlay backdrop-blur-xl">
      <div className="flex h-13 items-center gap-3 px-4">
        <div className="flex items-center gap-2 pr-1">
          <span className="flex size-6.5 items-center justify-center rounded-[7px] bg-ink text-canvas">
            <Flame className="size-3.5" />
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.02em]">brndn</span>
        </div>

        <div className="mx-1 h-5 w-px bg-line" />

        <Select
          value={team?.id}
          onValueChange={setSelectedTeamId}
          placeholder={teams.length === 0 ? 'No teams yet' : 'Select team'}
          options={sorted.map((t) => ({ value: t.id, label: t.name || 'Untitled team' }))}
          className="min-w-44"
          disabled={teams.length === 0}
        />

        {team ? <SelectionControls team={team} /> : null}

        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" onClick={() => setTeamsOpen(true)}>
            <Users className="size-4" /> Teams
          </Button>
          <Button variant="ghost" onClick={() => setSettingsOpen(true)}>
            <Settings className="size-4" /> Settings
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-3 px-4 pb-2.5">
        <Segmented value={activeTab} onChange={setActiveTab} options={MAIN_TABS} />
        {syncStatus ? <span className="truncate text-[11px] text-ink-3">{syncStatus}</span> : null}
        {syncError ? (
          <span className="max-w-2xl truncate text-[11px] text-negative" title={syncError}>
            {syncError}
          </span>
        ) : null}
      </div>
    </header>
  )
}
