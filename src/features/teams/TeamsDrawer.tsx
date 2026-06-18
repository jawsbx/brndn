import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Download, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react'
import { Drawer } from '@/components/ui/drawer'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/ui/section'
import { useAppStore } from '@/data/appStore'
import { db } from '@/data/db'
import { deleteTeam, exportTeams, importTeams, newTeam, saveTeam } from '@/data/teams'
import { alphaSort } from '@/lib/utils'
import type { Team } from '@/types'
import { DevelopersTab } from './DevelopersTab'
import { ReposTab } from './ReposTab'
import { BoardsTab } from './BoardsTab'

export function TeamsDrawer() {
  const open = useAppStore((s) => s.teamsOpen)
  const setOpen = useAppStore((s) => s.setTeamsOpen)
  const [editingId, setEditingId] = useState<string | null>(null)
  const teams = useLiveQuery(() => db.teams.toArray(), [], [])
  const editing = useLiveQuery(
    async () => (editingId ? db.teams.get(editingId) : undefined),
    [editingId],
  )

  const handleOpenChange = (next: boolean) => {
    if (!next) setEditingId(null)
    setOpen(next)
  }

  return (
    <Drawer
      open={open}
      onOpenChange={handleOpenChange}
      title={editing ? 'Edit Team' : 'Teams'}
      description={editing ? editing.name || 'New team' : `${teams.length} team${teams.length === 1 ? '' : 's'}`}
      width="w-[520px]"
      headerExtra={
        editing ? (
          <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
            <ChevronLeft className="size-3.5" /> All teams
          </Button>
        ) : undefined
      }
    >
      {editing ? (
        <TeamEditor team={editing} />
      ) : (
        <TeamList
          teams={teams}
          onEdit={setEditingId}
          onCreate={async () => {
            const team = newTeam()
            await saveTeam(team)
            setEditingId(team.id)
          }}
        />
      )}
    </Drawer>
  )
}

function TeamList({
  teams,
  onEdit,
  onCreate,
}: {
  teams: Team[]
  onEdit: (id: string) => void
  onCreate: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [importNote, setImportNote] = useState<string | null>(null)
  const sorted = alphaSort(teams, (t) => t.name || '~')

  const doExport = async () => {
    const json = await exportTeams()
    const blob = new Blob([json], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `brndn-teams-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const doImport = async (file: File) => {
    try {
      const count = await importTeams(await file.text())
      setImportNote(`Imported ${count} team${count === 1 ? '' : 's'}.`)
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e)
      setImportNote(`Import failed: ${detail}`)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line-2 px-5 py-3">
        <Button variant="primary" size="sm" onClick={onCreate}>
          <Plus className="size-3.5" /> New Team
        </Button>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5" /> Import
          </Button>
          <Button variant="ghost" size="sm" onClick={doExport} disabled={teams.length === 0}>
            <Download className="size-3.5" /> Export
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void doImport(file)
            e.target.value = ''
          }}
        />
      </div>
      {importNote ? (
        <p className="border-b border-line-2 bg-surface-2/60 px-5 py-2 text-[11px] text-ink-2">
          {importNote}
        </p>
      ) : null}
      {sorted.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No teams yet"
          message="Create a team to group developers, GitHub repositories, and Jira boards — or import a teams file from a colleague."
        />
      ) : (
        <ul className="divide-y divide-line-2">
          {sorted.map((team) => (
            <li key={team.id} className="group flex items-center gap-3 px-5 py-3 hover:bg-surface-2/50">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">
                  {team.name || <span className="text-ink-3 italic">Untitled team</span>}
                </div>
                <div className="mt-0.5 text-[11px] text-ink-3">
                  {team.developers.length} developers · {team.repos.length} repos ·{' '}
                  {team.boards.length} boards
                </div>
              </div>
              <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <Button variant="ghost" size="sm" onClick={() => onEdit(team.id)} title="Edit team">
                  <Pencil className="size-3.5" />
                </Button>
                {confirmDelete === team.id ? (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      deleteTeam(team.id).catch((e) =>
                        console.error('Failed to delete team:', e),
                      )
                      setConfirmDelete(null)
                    }}
                  >
                    Confirm
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Delete team"
                    onClick={() => setConfirmDelete(team.id)}
                  >
                    <Trash2 className="size-3.5 text-negative" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TeamEditor({ team }: { team: Team }) {
  const update = (patch: Partial<Team>) =>
    saveTeam({ ...team, ...patch }).catch((e) =>
      console.error('Failed to save team:', e),
    )
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line-2 px-5 py-4">
        <Field label="Team name">
          <Input
            value={team.name}
            onChange={(e) => update({ name: e.target.value })}
            placeholder="e.g. Payments Platform"
            autoFocus={!team.name}
          />
        </Field>
      </div>
      <Tabs defaultValue="developers" className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-line-2 px-5 py-2.5">
          <TabsList>
            <TabsTrigger value="developers">Developers</TabsTrigger>
            <TabsTrigger value="github">GitHub</TabsTrigger>
            <TabsTrigger value="jira">Jira</TabsTrigger>
          </TabsList>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TabsContent value="developers" className="outline-none">
            <DevelopersTab team={team} onChange={update} />
          </TabsContent>
          <TabsContent value="github" className="outline-none">
            <ReposTab team={team} onChange={update} />
          </TabsContent>
          <TabsContent value="jira" className="outline-none">
            <BoardsTab team={team} onChange={update} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
