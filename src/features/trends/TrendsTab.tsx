import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { TrendingUp } from 'lucide-react'
import { EmptyState, SectionCard } from '@/components/ui/section'
import { Select } from '@/components/ui/select'
import { useAppStore } from '@/data/appStore'
import { db } from '@/data/db'
import { buildEnriched } from '@/metrics/enrich'
import { rollupDevelopers } from '@/metrics/developers'
import { codeHygiene, sprintDelivery } from '@/metrics/delivery'
import { monteCarloForecast } from '@/metrics/monteCarlo'
import type { Snapshot } from '@/types'

const COLORS = {
  accent: '#0a84ff',
  violet: '#bf5af2',
  positive: '#30d158',
  caution: '#ff9f0a',
  negative: '#ff453a',
  ink3: '#86868b',
}

interface PeriodMetrics {
  label: string
  startDate: string
  delivered: number
  committed: number
  accuracy?: number
  issueCycle?: number
  subtaskCycle?: number
  carryOver?: number
  scopeCreep?: number
  prsCreated: number
  prsReviewed: number
  prsMerged: number
  devIssueCycle: Record<string, number | undefined>
  devSubtaskCycle: Record<string, number | undefined>
}

/** Trends read only locally saved snapshots — never the network. */
export function TrendsTab() {
  const selectedTeamId = useAppStore((s) => s.selectedTeamId)
  const team = useLiveQuery(
    async () => (selectedTeamId ? db.teams.get(selectedTeamId) : undefined),
    [selectedTeamId],
  )
  const calendar = useLiveQuery(
    async () => (selectedTeamId ? db.calendars.get(selectedTeamId) : undefined),
    [selectedTeamId],
  )
  const snapshots = useLiveQuery(
    () =>
      selectedTeamId
        ? db.snapshots.where('teamId').equals(selectedTeamId).toArray()
        : Promise.resolve([] as Snapshot[]),
    [selectedTeamId],
    [] as Snapshot[],
  )
  const [devFilter, setDevFilter] = useState<string>('overall')

  const periods = useMemo<PeriodMetrics[]>(() => {
    if (!team) return []
    return [...snapshots]
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((snap) => {
        const data = buildEnriched(snap, team, calendar)
        const delivery = sprintDelivery(data)
        const code = codeHygiene(data)
        const rollups = rollupDevelopers(data)
        const reviewedCount = data.prs.filter((p) => p.reviews.length > 0).length
        return {
          label: snap.label,
          startDate: snap.startDate,
          delivered: delivery.deliveredPoints,
          committed: delivery.committedPoints,
          accuracy:
            delivery.commitmentAccuracy != null
              ? Math.round(delivery.commitmentAccuracy * 100)
              : undefined,
          issueCycle: round1(delivery.avgIssueCycleDays),
          subtaskCycle: round1(delivery.avgSubtaskCycleDays),
          carryOver: delivery.carryOverRate != null ? Math.round(delivery.carryOverRate * 100) : undefined,
          scopeCreep: delivery.scopeCreep != null ? Math.round(delivery.scopeCreep * 100) : undefined,
          prsCreated: code.prCount,
          prsReviewed: reviewedCount,
          prsMerged: code.mergedCount,
          devIssueCycle: Object.fromEntries(
            rollups.map((r) => [r.developer.id, round1(r.avgIssueCycleDays)]),
          ),
          devSubtaskCycle: Object.fromEntries(
            rollups.map((r) => [r.developer.id, round1(r.avgSubtaskCycleDays)]),
          ),
        }
      })
  }, [snapshots, team, calendar])

  const forecast = useMemo(
    () => monteCarloForecast(periods.map((p) => p.delivered), 3),
    [periods],
  )

  if (!team) {
    return (
      <EmptyState
        icon={<TrendingUp />}
        title="Select a team"
        message="Trends aggregate every sprint and date range you've already saved for a team."
      />
    )
  }
  if (periods.length === 0) {
    return (
      <EmptyState
        icon={<TrendingUp />}
        title="No saved selections yet"
        message="Trends are computed purely from locally cached snapshots. Load a few sprints or date ranges from the top bar and they'll accumulate here — no extra API calls."
      />
    )
  }

  const forecastData = [
    ...periods.map((p) => ({ label: p.label, delivered: p.delivered })),
    ...forecast.map((f) => ({
      label: `+${f.period}`,
      p50: Math.round(f.p50),
      band: [Math.round(f.p10), Math.round(f.p90)],
    })),
  ]

  const cycleData =
    devFilter === 'overall'
      ? periods.map((p) => ({ label: p.label, issue: p.issueCycle, subtask: p.subtaskCycle }))
      : periods.map((p) => ({
          label: p.label,
          issue: p.devIssueCycle[devFilter],
          subtask: p.devSubtaskCycle[devFilter],
        }))

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      <SectionCard
        title="Velocity & Commitment Accuracy"
        subtitle={`${periods.length} saved period${periods.length === 1 ? '' : 's'} · committed vs delivered points with accuracy %`}
      >
        <Chart>
          <ComposedChart data={periods}>
            <CartesianGrid strokeOpacity={0.12} vertical={false} />
            <XAxis dataKey="label" tick={tick} />
            <YAxis yAxisId="pts" tick={tick} width={32} />
            <YAxis yAxisId="pct" orientation="right" unit="%" tick={tick} width={42} domain={[0, 120]} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={legendStyle} />
            <Bar yAxisId="pts" dataKey="committed" name="Committed" fill={COLORS.ink3} fillOpacity={0.35} radius={[4, 4, 0, 0]} />
            <Bar yAxisId="pts" dataKey="delivered" name="Delivered" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
            <Line yAxisId="pct" dataKey="accuracy" name="Accuracy %" stroke={COLORS.positive} strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart>
        </Chart>
        <h4 className="mt-5 mb-1 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
          Monte Carlo forecast — next 3 periods (P10–P90 band, P50 line)
        </h4>
        <Chart height={200}>
          <ComposedChart data={forecastData}>
            <CartesianGrid strokeOpacity={0.12} vertical={false} />
            <XAxis dataKey="label" tick={tick} />
            <YAxis tick={tick} width={32} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="delivered" name="Delivered" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
            <Area dataKey="band" name="P10–P90" stroke="none" fill={COLORS.violet} fillOpacity={0.18} />
            <Line dataKey="p50" name="P50 forecast" stroke={COLORS.violet} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
          </ComposedChart>
        </Chart>
      </SectionCard>

      <SectionCard
        title="Issue & Sub-task Cycle Time"
        subtitle="Average business days per period"
        actions={
          <Select
            value={devFilter}
            onValueChange={setDevFilter}
            options={[
              { value: 'overall', label: 'Overall' },
              ...team.developers.map((d) => ({ value: d.id, label: d.name })),
            ]}
            className="w-44"
          />
        }
      >
        <Chart>
          <ComposedChart data={cycleData}>
            <CartesianGrid strokeOpacity={0.12} vertical={false} />
            <XAxis dataKey="label" tick={tick} />
            <YAxis tick={tick} width={32} unit="d" />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={legendStyle} />
            <Line dataKey="issue" name="Issue cycle" stroke={COLORS.accent} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            <Line dataKey="subtask" name="Sub-task cycle" stroke={COLORS.caution} strokeWidth={2} dot={{ r: 3 }} connectNulls />
          </ComposedChart>
        </Chart>
      </SectionCard>

      <SectionCard title="Carry-over & Scope Creep" subtitle="Percent of sprint scope per period">
        <Chart>
          <ComposedChart data={periods}>
            <CartesianGrid strokeOpacity={0.12} vertical={false} />
            <XAxis dataKey="label" tick={tick} />
            <YAxis tick={tick} width={42} unit="%" />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={legendStyle} />
            <Line dataKey="carryOver" name="Carry-over %" stroke={COLORS.violet} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            <Line dataKey="scopeCreep" name="Scope creep %" stroke={COLORS.negative} strokeWidth={2} dot={{ r: 3 }} connectNulls />
          </ComposedChart>
        </Chart>
      </SectionCard>

      <SectionCard title="PR Flow" subtitle="Pull requests created, reviewed, and merged per period">
        <Chart>
          <ComposedChart data={periods}>
            <CartesianGrid strokeOpacity={0.12} vertical={false} />
            <XAxis dataKey="label" tick={tick} />
            <YAxis tick={tick} width={32} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={legendStyle} />
            <Bar dataKey="prsCreated" name="Created" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
            <Bar dataKey="prsReviewed" name="Reviewed" fill={COLORS.positive} radius={[4, 4, 0, 0]} />
            <Bar dataKey="prsMerged" name="Merged" fill={COLORS.violet} radius={[4, 4, 0, 0]} />
          </ComposedChart>
        </Chart>
      </SectionCard>
    </div>
  )
}

function Chart({ children, height = 260 }: { children: React.ReactElement; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  )
}

const tick = { fontSize: 10.5, fill: 'var(--color-ink-3)' }
const tooltipStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line)',
  borderRadius: 10,
  fontSize: 11,
  color: 'var(--color-ink)',
}
const legendStyle: React.CSSProperties = { fontSize: 11 }

function round1(v: number | undefined): number | undefined {
  return v == null ? undefined : Math.round(v * 10) / 10
}
