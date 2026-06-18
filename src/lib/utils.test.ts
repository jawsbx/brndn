import { describe, expect, it } from 'vitest'
import { cn, alphaSort, githubAvatarUrl, daysBetween, formatDays, formatPercent, formatNumber, isoDate, average, sum, median } from './utils'

describe('cn', () => {
  it('joins truthy class names', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c')
  })

  it('filters out falsy values', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })

  it('returns empty string when all falsy', () => {
    expect(cn(false, null, undefined)).toBe('')
  })
})

describe('alphaSort', () => {
  it('sorts alphabetically by key', () => {
    const items = [{ name: 'Charlie' }, { name: 'Alice' }, { name: 'Bob' }]
    const sorted = alphaSort(items, (i) => i.name)
    expect(sorted.map((i) => i.name)).toEqual(['Alice', 'Bob', 'Charlie'])
  })

  it('does not mutate the original array', () => {
    const items = [{ name: 'B' }, { name: 'A' }]
    alphaSort(items, (i) => i.name)
    expect(items[0].name).toBe('B')
  })

  it('is case-insensitive', () => {
    const items = [{ n: 'banana' }, { n: 'Apple' }]
    const sorted = alphaSort(items, (i) => i.n)
    expect(sorted.map((i) => i.n)).toEqual(['Apple', 'banana'])
  })
})

describe('githubAvatarUrl', () => {
  it('builds the avatar URL with default size', () => {
    expect(githubAvatarUrl('octocat')).toBe('https://github.com/octocat.png?size=64')
  })

  it('accepts a custom size', () => {
    expect(githubAvatarUrl('octocat', 128)).toBe('https://github.com/octocat.png?size=128')
  })

  it('encodes special characters in login', () => {
    expect(githubAvatarUrl('user name')).toBe('https://github.com/user%20name.png?size=64')
  })
})

describe('daysBetween', () => {
  it('computes calendar days between two dates', () => {
    expect(daysBetween('2026-06-01', '2026-06-04')).toBeCloseTo(3)
  })

  it('returns negative for inverted range', () => {
    expect(daysBetween('2026-06-04', '2026-06-01')).toBeCloseTo(-3)
  })

  it('returns 0 for identical dates', () => {
    expect(daysBetween('2026-06-01', '2026-06-01')).toBe(0)
  })

  it('handles fractional days via ISO timestamps', () => {
    expect(daysBetween('2026-06-01T00:00:00Z', '2026-06-01T12:00:00Z')).toBeCloseTo(0.5)
  })
})

describe('formatDays', () => {
  it('formats days >= 1', () => {
    expect(formatDays(2.5)).toBe('2.5d')
    expect(formatDays(1)).toBe('1.0d')
  })

  it('formats hours when < 1 day but >= 1 hour', () => {
    expect(formatDays(0.5)).toBe('12h')
    expect(formatDays(1 / 24)).toBe('1h')
  })

  it('formats minutes when < 1 hour', () => {
    expect(formatDays(0.005)).toBe('7m')
  })

  it('returns minimum of 1m', () => {
    expect(formatDays(0.0001)).toBe('1m')
  })

  it('returns dash for null/undefined/NaN/negative', () => {
    expect(formatDays(null)).toBe('—')
    expect(formatDays(undefined)).toBe('—')
    expect(formatDays(NaN)).toBe('—')
    expect(formatDays(-1)).toBe('—')
  })
})

describe('formatPercent', () => {
  it('formats a fraction as percentage', () => {
    expect(formatPercent(0.85)).toBe('85%')
    expect(formatPercent(1)).toBe('100%')
    expect(formatPercent(0)).toBe('0%')
  })

  it('respects digit precision', () => {
    expect(formatPercent(0.8567, 1)).toBe('85.7%')
    expect(formatPercent(0.8567, 2)).toBe('85.67%')
  })

  it('returns dash for null/undefined/NaN', () => {
    expect(formatPercent(null)).toBe('—')
    expect(formatPercent(undefined)).toBe('—')
    expect(formatPercent(NaN)).toBe('—')
  })
})

describe('formatNumber', () => {
  it('formats numbers', () => {
    expect(formatNumber(42)).toBe('42')
    expect(formatNumber(0)).toBe('0')
  })

  it('respects digit precision', () => {
    expect(formatNumber(3.14159, 2)).toBe('3.14')
  })

  it('returns dash for null/undefined/NaN', () => {
    expect(formatNumber(null)).toBe('—')
    expect(formatNumber(undefined)).toBe('—')
    expect(formatNumber(NaN)).toBe('—')
  })
})

describe('isoDate', () => {
  it('formats a Date as yyyy-MM-dd', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(isoDate(new Date(2026, 11, 31))).toBe('2026-12-31')
  })

  it('zero-pads single-digit months and days', () => {
    expect(isoDate(new Date(2026, 5, 3))).toBe('2026-06-03')
  })
})

describe('average', () => {
  it('computes the arithmetic mean', () => {
    expect(average([10, 20, 30])).toBe(20)
  })

  it('returns undefined for empty array', () => {
    expect(average([])).toBeUndefined()
  })

  it('ignores non-finite values', () => {
    expect(average([10, Infinity, 20, NaN])).toBe(15)
  })

  it('returns the single value for length 1', () => {
    expect(average([42])).toBe(42)
  })
})

describe('sum', () => {
  it('sums numbers', () => {
    expect(sum([1, 2, 3])).toBe(6)
  })

  it('returns 0 for empty array', () => {
    expect(sum([])).toBe(0)
  })

  it('ignores non-finite values', () => {
    expect(sum([10, Infinity, 5, NaN])).toBe(15)
  })
})

describe('median', () => {
  it('returns the middle value for odd-length arrays', () => {
    expect(median([3, 1, 2])).toBe(2)
  })

  it('returns the average of two middle values for even-length', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5)
  })

  it('returns undefined for empty array', () => {
    expect(median([])).toBeUndefined()
  })

  it('ignores non-finite values', () => {
    expect(median([5, Infinity, 10, NaN])).toBe(7.5)
  })

  it('handles single element', () => {
    expect(median([7])).toBe(7)
  })
})
