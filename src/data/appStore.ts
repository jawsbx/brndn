import { create } from 'zustand'
import type { Selection } from '@/types'

export type MainTab = 'overview' | 'stories' | 'developers' | 'pulls' | 'trends'

interface AppState {
  activeTab: MainTab
  settingsOpen: boolean
  teamsOpen: boolean
  selectedTeamId: string | null
  selection: Selection | null
  syncing: boolean
  syncStatus: string | null
  syncError: string | null
  setActiveTab: (tab: MainTab) => void
  setSettingsOpen: (open: boolean) => void
  setTeamsOpen: (open: boolean) => void
  setSelectedTeamId: (id: string | null) => void
  setSelection: (selection: Selection | null) => void
  setSync: (syncing: boolean, status?: string | null, error?: string | null) => void
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'overview',
  settingsOpen: false,
  teamsOpen: false,
  selectedTeamId: localStorage.getItem('brndn:selectedTeamId'),
  selection: null,
  syncing: false,
  syncStatus: null,
  syncError: null,
  setActiveTab: (activeTab) => set({ activeTab }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setTeamsOpen: (teamsOpen) => set({ teamsOpen }),
  setSelectedTeamId: (selectedTeamId) => {
    if (selectedTeamId) localStorage.setItem('brndn:selectedTeamId', selectedTeamId)
    else localStorage.removeItem('brndn:selectedTeamId')
    set({ selectedTeamId, selection: null })
  },
  setSelection: (selection) => set({ selection }),
  setSync: (syncing, status = null, error = null) =>
    set({ syncing, syncStatus: status, syncError: error }),
}))
