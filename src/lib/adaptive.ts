import type { KeyConfig } from './keys'
import { focusesOf, generate, type Problem } from './problems'
import { weighted, type Rng } from './rng'
import type { KeyStat } from './store'

/** Mastery 0–1: 70% accuracy + 30% speed, scaled down below 10 attempts; null without data */
export function mastery(k?: KeyStat): number | null {
  if (!k || k.ok + k.err === 0) return null
  const acc = k.ok / (k.ok + k.err)
  const avg = k.rtN ? k.rt / k.rtN : 4000
  const speed = Math.max(0, Math.min(1, (4000 - avg) / 3200)) // Full marks at 0.8s, zero at 4s
  return (acc * 0.7 + speed * 0.3) * Math.min(1, (k.ok + k.err) / 10)
}

/** Task weight: the higher the error rate and the slower the reaction, the more often it appears */
export function weight(k: KeyStat | undefined, strength = 1) {
  if (!k || k.ok + k.err === 0) return 1.5
  const err = k.err / (k.ok + k.err)
  const slow = k.rtN ? Math.max(0, Math.min(2, (k.rt / k.rtN - 1000) / 1000)) : 0
  return 1 + strength * (err * 4 + slow)
}

export class Picker {
  private seen = new Set<string>()
  private retry: { focus: string; level: number; due: number }[] = []
  private served = 0
  private lastFocus = ''
  constructor(private levels: number[], private r: Rng, private strength: number, private maxSteps = Infinity) {}

  /** A missed shortcut comes back two tasks later */
  requeue(level: number, focus: string) {
    if (!this.retry.some(x => x.focus === focus)) this.retry.push({ focus, level, due: this.served + 2 })
  }

  next(c: KeyConfig, keys: Record<string, KeyStat>): Problem | null {
    const pool = this.levels.flatMap(level => focusesOf(level, c).map(focus => ({ level, focus })))
    if (!pool.length) return null
    this.served++
    const due = this.retry.findIndex(x => x.due <= this.served && pool.some(p => p.focus === x.focus && p.level === x.level))
    const forced = due >= 0 ? this.retry.splice(due, 1)[0] : null
    let fallback: Problem | null = null
    for (let i = 0; i < 400; i++) {
      const p = forced && i < 60 ? forced : weighted(this.r, pool, x => weight(keys[x.focus], this.strength) * (x.focus === this.lastFocus && pool.length > 1 ? 0.3 : 1))
      const q = generate(p.level, p.focus, this.r, c)
      if (!q || q.steps.length > this.maxSteps) continue
      if (this.seen.has(q.key)) { fallback = q; continue }
      this.seen.add(q.key)
      this.lastFocus = p.focus
      return q
    }
    return fallback
  }
}
