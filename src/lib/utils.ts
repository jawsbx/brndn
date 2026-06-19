export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function uid(): string {
  return crypto.randomUUID()
}

export function alphaSort<T>(items: T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => key(a).localeCompare(key(b), undefined, { sensitivity: 'base' }))
}

export function githubAvatarUrl(login: string, size = 64): string {
  return `https://github.com/${encodeURIComponent(login)}.png?size=${size}`
}

export const DAY_MS = 86_400_000

export function daysBetween(from: string | Date, to: string | Date): number {
  return (new Date(to).getTime() - new Date(from).getTime()) / DAY_MS
}

/** "2.5d", "6h", "45m" — humanized durations from fractional days */
export function formatDays(days: number | undefined | null): string {
  if (days == null || Number.isNaN(days)) return '—'
  if (days < 0) return '—'
  if (days >= 1) return `${days.toFixed(1)}d`
  const hours = days * 24
  if (hours >= 1) return `${hours.toFixed(0)}h`
  return `${Math.max(1, Math.round(hours * 60))}m`
}

export function formatPercent(value: number | undefined | null, digits = 0): string {
  if (value == null || Number.isNaN(value)) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function formatNumber(value: number | undefined | null, digits = 0): string {
  if (value == null || Number.isNaN(value)) return '—'
  return value.toLocaleString(undefined, { maximumFractionDigits: digits })
}

export function formatDate(iso: string | undefined | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function isoDate(d: Date): string {
  const y = d.getFullYear()
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function average(values: number[]): number | undefined {
  const valid = values.filter((v) => Number.isFinite(v))
  if (valid.length === 0) return undefined
  return valid.reduce((a, b) => a + b, 0) / valid.length
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)
}

export function median(values: number[]): number | undefined {
  const valid = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (valid.length === 0) return undefined
  const mid = Math.floor(valid.length / 2)
  return valid.length % 2 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2
}

export function numbers(values: Array<number | undefined | null>): number[] {
  return values.filter((v): v is number => v != null)
}

export function safeRate(numerator: number, denominator: number): number | undefined {
  return denominator > 0 ? numerator / denominator : undefined
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export function round1(v: number | undefined): number | undefined {
  return v == null ? undefined : Math.round(v * 10) / 10
}
