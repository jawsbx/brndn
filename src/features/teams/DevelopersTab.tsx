import { useState } from 'react'
import { Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/section'
import { alphaSort, uid } from '@/lib/utils'
import type { Developer, Team } from '@/types'

const BLANK = { name: '', email: '', githubId: '' }

export function DevelopersTab({
  team,
  onChange,
}: {
  team: Team
  onChange: (patch: Partial<Team>) => void
}) {
  const [editing, setEditing] = useState<Developer | null>(null)
  const [adding, setAdding] = useState(false)

  const save = (dev: Developer) => {
    const exists = team.developers.some((d) => d.id === dev.id)
    onChange({
      developers: exists
        ? team.developers.map((d) => (d.id === dev.id ? dev : d))
        : [...team.developers, dev],
    })
    setEditing(null)
    setAdding(false)
  }

  const remove = (id: string) => {
    onChange({ developers: team.developers.filter((d) => d.id !== id) })
  }

  const sorted = alphaSort(team.developers, (d) => d.name)

  return (
    <div className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] text-ink-3">
          {team.developers.length} developer{team.developers.length === 1 ? '' : 's'}
        </span>
        <Button variant="primary" size="sm" onClick={() => setAdding(true)} disabled={adding}>
          <Plus className="size-3.5" /> Add Developer
        </Button>
      </div>

      {adding ? (
        <DeveloperForm
          initial={{ id: uid(), ...BLANK }}
          onSave={save}
          onCancel={() => setAdding(false)}
        />
      ) : null}

      {sorted.length === 0 && !adding ? (
        <EmptyState
          icon={<UserRound />}
          title="No developers"
          message="Add the people on this team. Email links work to Jira; GitHub ID links code activity."
        />
      ) : (
        <ul className="space-y-2">
          {sorted.map((dev) =>
            editing?.id === dev.id ? (
              <li key={dev.id}>
                <DeveloperForm initial={dev} onSave={save} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <li
                key={dev.id}
                className="group flex items-center gap-3 rounded-xl border border-line-2 bg-surface px-3.5 py-2.5 shadow-card"
              >
                <Avatar githubId={dev.githubId} name={dev.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{dev.name}</div>
                  <div className="truncate text-[11px] text-ink-3">
                    {dev.email}
                    {dev.email && dev.githubId ? ' · ' : ''}
                    {dev.githubId ? `@${dev.githubId}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <Button variant="ghost" size="sm" title="Edit" onClick={() => setEditing(dev)}>
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="sm" title="Remove" onClick={() => remove(dev.id)}>
                    <Trash2 className="size-3.5 text-negative" />
                  </Button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  )
}

function DeveloperForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: Developer
  onSave: (dev: Developer) => void
  onCancel: () => void
}) {
  const [dev, setDev] = useState(initial)
  const valid = dev.name.trim().length > 0
  return (
    <div className="mb-3 space-y-3 rounded-xl border border-accent/30 bg-surface p-4 shadow-card">
      <Field label="Name">
        <Input
          value={dev.name}
          onChange={(e) => setDev({ ...dev, name: e.target.value })}
          placeholder="Ada Lovelace"
          autoFocus
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Email (Jira)">
          <Input
            type="email"
            value={dev.email}
            onChange={(e) => setDev({ ...dev, email: e.target.value })}
            placeholder="ada@company.com"
          />
        </Field>
        <Field label="GitHub ID">
          <Input
            value={dev.githubId}
            onChange={(e) => setDev({ ...dev, githubId: e.target.value.replace(/^@/, '') })}
            placeholder="ada-lovelace"
            spellCheck={false}
          />
        </Field>
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" disabled={!valid} onClick={() => onSave(dev)}>
          Save Developer
        </Button>
      </div>
    </div>
  )
}
