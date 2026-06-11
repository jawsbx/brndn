export interface ForecastPoint {
  period: number
  p10: number
  p50: number
  p90: number
}

/** Deterministic PRNG so forecasts are stable between renders. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

/**
 * Bootstrap Monte Carlo velocity forecast: resamples historical per-period
 * velocities to simulate cumulative delivery over the next `periods`.
 * Returns per-period P10/P50/P90 of points delivered in that period.
 */
export function monteCarloForecast(
  historicalVelocities: number[],
  periods = 3,
  runs = 5000,
): ForecastPoint[] {
  const history = historicalVelocities.filter((v) => Number.isFinite(v) && v >= 0)
  if (history.length === 0) return []
  const rand = mulberry32(0xb4d5eed)
  const perPeriod: number[][] = Array.from({ length: periods }, () => [])
  for (let run = 0; run < runs; run++) {
    for (let p = 0; p < periods; p++) {
      perPeriod[p].push(history[Math.floor(rand() * history.length)])
    }
  }
  return perPeriod.map((samples, i) => {
    const sorted = [...samples].sort((a, b) => a - b)
    return {
      period: i + 1,
      p10: percentile(sorted, 0.1),
      p50: percentile(sorted, 0.5),
      p90: percentile(sorted, 0.9),
    }
  })
}
