import { z } from 'zod'
import { db } from './db'
import { uid } from '@/lib/utils'
import type { Team, TeamCalendar } from '@/types'

const developerSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  email: z.string(),
  githubId: z.string(),
})

const boardSchema = z.object({
  boardId: z.number(),
  boardName: z.string(),
  projectKey: z.string(),
  type: z.enum(['scrum', 'kanban']),
})

export const teamSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  developers: z.array(developerSchema),
  repos: z.array(z.string()),
  boards: z.array(boardSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const exportSchema = z.object({
  app: z.literal('brndn'),
  version: z.literal(1),
  exportedAt: z.string(),
  teams: z.array(teamSchema),
})

export type TeamsExport = z.infer<typeof exportSchema>

export function newTeam(): Team {
  const now = new Date().toISOString()
  return { id: uid(), name: '', developers: [], repos: [], boards: [], createdAt: now, updatedAt: now }
}

export async function saveTeam(team: Team): Promise<void> {
  await db.teams.put({ ...team, updatedAt: new Date().toISOString() })
}

export async function deleteTeam(teamId: string): Promise<void> {
  await db.transaction('rw', [db.teams, db.calendars, db.snapshots], async () => {
    await db.teams.delete(teamId)
    await db.calendars.delete(teamId)
    await db.snapshots.where('teamId').equals(teamId).delete()
  })
}

export async function exportTeams(): Promise<string> {
  const teams = await db.teams.toArray()
  const payload: TeamsExport = {
    app: 'brndn',
    version: 1,
    exportedAt: new Date().toISOString(),
    teams,
  }
  return JSON.stringify(payload, null, 2)
}

/** Imports teams from an export file; existing teams with the same id are replaced. */
export async function importTeams(json: string): Promise<number> {
  const parsed = exportSchema.parse(JSON.parse(json))
  await db.teams.bulkPut(parsed.teams)
  return parsed.teams.length
}

export async function getCalendar(teamId: string): Promise<TeamCalendar> {
  const row = await db.calendars.get(teamId)
  return row ?? { teamId, holidays: [], timeOff: [] }
}

export async function saveCalendar(calendar: TeamCalendar): Promise<void> {
  await db.calendars.put(calendar)
}
