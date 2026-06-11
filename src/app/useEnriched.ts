import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/data/db'
import { useAppStore } from '@/data/appStore'
import { useCurrentSnapshot } from '@/features/selection/SelectionControls'
import { buildEnriched, type EnrichedData } from '@/metrics/enrich'

/** Snapshot + team + calendar joined into the metric-ready model all tabs read. */
export function useEnriched(): EnrichedData | null {
  const selectedTeamId = useAppStore((s) => s.selectedTeamId)
  const team = useLiveQuery(
    async () => (selectedTeamId ? db.teams.get(selectedTeamId) : undefined),
    [selectedTeamId],
  )
  const calendar = useLiveQuery(
    async () => (selectedTeamId ? db.calendars.get(selectedTeamId) : undefined),
    [selectedTeamId],
  )
  const snapshot = useCurrentSnapshot()

  return useMemo(() => {
    if (!snapshot || !team) return null
    return buildEnriched(snapshot, team, calendar)
  }, [snapshot, team, calendar])
}
