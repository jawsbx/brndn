import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarOff, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { SectionCard } from '@/components/ui/section'
import { Avatar } from '@/components/ui/avatar'
import { db } from '@/data/db'
import { saveCalendar } from '@/data/teams'
import { uid, formatDate } from '@/lib/utils'
import type { Team, TeamCalendar } from '@/types'

/**
 * Holidays apply to the whole team; time off to one developer. Both are
 * excluded from business-day cycle-time math for the affected people.
 */
export function CalendarEditor({ team }: { team: Team }) {
  const calendar = useLiveQuery(() => db.calendars.get(team.id), [team.id])
  const cal: TeamCalendar = calendar ?? { teamId: team.id, holidays: [], timeOff: [] }

  const [holidayDate, setHolidayDate] = useState('')
  const [holidayName, setHolidayName] = useState('')
  const [offDev, setOffDev] = useState<string | undefined>()
  const [offStart, setOffStart] = useState('')
  const [offEnd, setOffEnd] = useState('')

  const devName = (id: string) => team.developers.find((d) => d.id === id)

  return (
    <SectionCard
      title="Holidays & Time Off"
      subtitle="Excluded from cycle-time calculations for the selected range"
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <h4 className="mb-2 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
            Team holidays
          </h4>
          <div className="mb-2 flex items-center gap-2">
            <Input
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              className="w-36"
            />
            <Input
              value={holidayName}
              onChange={(e) => setHolidayName(e.target.value)}
              placeholder="Holiday name"
              className="flex-1"
            />
            <Button
              size="sm"
              disabled={!holidayDate}
              onClick={() => {
                saveCalendar({
                  ...cal,
                  holidays: [
                    ...cal.holidays,
                    { id: uid(), date: holidayDate, name: holidayName || 'Holiday' },
                  ],
                }).catch((e) => console.error('Failed to save calendar:', e))
                setHolidayDate('')
                setHolidayName('')
              }}
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
          {cal.holidays.length === 0 ? (
            <p className="py-3 text-center text-[11px] text-ink-3">No holidays recorded.</p>
          ) : (
            <ul className="space-y-1">
              {[...cal.holidays]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((h) => (
                  <li
                    key={h.id}
                    className="group flex items-center gap-2 rounded-lg border border-line-2 bg-surface-2/40 px-2.5 py-1.5 text-xs"
                  >
                    <CalendarOff className="size-3.5 text-ink-3" />
                    <span className="font-medium tabular-nums">{formatDate(h.date)}</span>
                    <span className="flex-1 truncate text-ink-2">{h.name}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="opacity-0 group-hover:opacity-100"
                      title="Remove holiday"
                      onClick={() =>
                        saveCalendar({
                          ...cal,
                          holidays: cal.holidays.filter((x) => x.id !== h.id),
                        }).catch((e) => console.error('Failed to save calendar:', e))
                      }
                    >
                      <Trash2 className="size-3 text-negative" />
                    </Button>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="mb-2 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
            Developer time off
          </h4>
          <div className="mb-2 flex items-center gap-2">
            <Select
              value={offDev}
              onValueChange={setOffDev}
              placeholder="Developer"
              options={team.developers.map((d) => ({ value: d.id, label: d.name }))}
              className="w-40"
            />
            <Input type="date" value={offStart} onChange={(e) => setOffStart(e.target.value)} className="w-34" />
            <Input type="date" value={offEnd} onChange={(e) => setOffEnd(e.target.value)} className="w-34" />
            <Button
              size="sm"
              disabled={!offDev || !offStart || !offEnd || offEnd < offStart}
              onClick={() => {
                saveCalendar({
                  ...cal,
                  timeOff: [
                    ...cal.timeOff,
                    { id: uid(), developerId: offDev!, start: offStart, end: offEnd },
                  ],
                }).catch((e) => console.error('Failed to save calendar:', e))
                setOffStart('')
                setOffEnd('')
              }}
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
          {cal.timeOff.length === 0 ? (
            <p className="py-3 text-center text-[11px] text-ink-3">No time off recorded.</p>
          ) : (
            <ul className="space-y-1">
              {[...cal.timeOff]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map((entry) => {
                  const dev = devName(entry.developerId)
                  return (
                    <li
                      key={entry.id}
                      className="group flex items-center gap-2 rounded-lg border border-line-2 bg-surface-2/40 px-2.5 py-1.5 text-xs"
                    >
                      <Avatar githubId={dev?.githubId} name={dev?.name ?? 'Unknown'} size="sm" />
                      <span className="w-32 truncate font-medium">{dev?.name ?? 'Unknown'}</span>
                      <span className="flex-1 text-ink-2 tabular-nums">
                        {formatDate(entry.start)} → {formatDate(entry.end)}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="opacity-0 group-hover:opacity-100"
                        title="Remove time off"
                        onClick={() =>
                          saveCalendar({
                            ...cal,
                            timeOff: cal.timeOff.filter((x) => x.id !== entry.id),
                          }).catch((e) => console.error('Failed to save calendar:', e))
                        }
                      >
                        <Trash2 className="size-3 text-negative" />
                      </Button>
                    </li>
                  )
                })}
            </ul>
          )}
        </div>
      </div>
    </SectionCard>
  )
}
