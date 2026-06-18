import { lazy, Suspense } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { BarChart3, Loader2 } from 'lucide-react'
import { TopBar } from './TopBar'
import { SettingsDrawer } from '@/features/settings/SettingsDrawer'
import { TeamsDrawer } from '@/features/teams/TeamsDrawer'
import { OverviewTab } from '@/features/overview/OverviewTab'
import { StoriesTab } from '@/features/stories/StoriesTab'
import { DevelopersTab } from '@/features/developers/DevelopersTab'
import { PullRequestsTab } from '@/features/pullRequests/PullRequestsTab'

const TrendsTab = lazy(() =>
  import('@/features/trends/TrendsTab').then((m) => ({ default: m.TrendsTab })),
)
import { EmptyState } from '@/components/ui/section'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/data/appStore'
import { seedDemoData } from '@/data/demo'
import { useEnriched } from './useEnriched'

export function App() {
  const activeTab = useAppStore((s) => s.activeTab)
  const selectedTeamId = useAppStore((s) => s.selectedTeamId)
  const selection = useAppStore((s) => s.selection)
  const setTeamsOpen = useAppStore((s) => s.setTeamsOpen)
  const data = useEnriched()

  return (
    <Tooltip.Provider delayDuration={250}>
      <div className="flex h-full flex-col">
        <TopBar />
        <main className="min-h-0 flex-1 overflow-y-auto">
          {activeTab === 'trends' ? (
            <Suspense
              fallback={
                <div className="flex justify-center py-20 text-ink-3">
                  <Loader2 className="size-5 animate-spin" />
                </div>
              }
            >
              <TrendsTab />
            </Suspense>
          ) : !selectedTeamId ? (
            <EmptyState
              icon={<BarChart3 />}
              title="Welcome to Burndown"
              message="Pick a team in the top bar — or create one — then choose a sprint or date range to review delivery metrics across Jira and GitHub."
              action={
                <div className="flex items-center gap-2">
                  <Button variant="primary" onClick={() => setTeamsOpen(true)}>
                    Create a team
                  </Button>
                  <Button
                    onClick={() =>
                      void seedDemoData()
                        .then((teamId) =>
                          useAppStore.getState().setSelectedTeamId(teamId),
                        )
                        .catch((e) =>
                          useAppStore.getState().setSync(false, null, e instanceof Error ? e.message : String(e)),
                        )
                    }
                  >
                    Load sample data
                  </Button>
                </div>
              }
            />
          ) : !selection ? (
            <EmptyState
              icon={<BarChart3 />}
              title="Choose a review window"
              message="Select a sprint or date range in the top bar. Cached selections load instantly; new ones are fetched once and saved locally."
            />
          ) : !data ? (
            <EmptyState
              icon={<BarChart3 />}
              title="No data for this selection yet"
              message="If a fetch is running its progress shows in the top bar; otherwise press Refresh to pull this window from Jira and GitHub."
            />
          ) : activeTab === 'overview' ? (
            <OverviewTab data={data} />
          ) : activeTab === 'stories' ? (
            <StoriesTab data={data} />
          ) : activeTab === 'developers' ? (
            <DevelopersTab data={data} />
          ) : (
            <PullRequestsTab data={data} />
          )}
        </main>
      </div>
      <SettingsDrawer />
      <TeamsDrawer />
    </Tooltip.Provider>
  )
}
