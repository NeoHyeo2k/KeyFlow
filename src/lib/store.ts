import { detectLang, setLang, type Lang } from './i18n'
import { useSyncExternalStore } from 'react'
import { IDENTITY, type KeyConfig } from './keys'

export interface Settings extends KeyConfig {
  lang: Lang
  theme: 'dark' | 'light'
  kbSize: '75' | 'full'
  showKeyboard: boolean
  noMouse: boolean
  fontSize: number
  mode: 'teach' | 'muscle'
  timedSecs: 30 | 60 | 120
  timedLevels: number[]
}
export interface Day { ms: number; done: number; ok: number; err: number }
export interface KeyStat { ok: number; err: number; rt: number; rtN: number }
export interface TimedBest { done: number; accuracy: number; avgRt: number; date: string }
export interface LevelBest { accuracy: number; avgRt: number; rounds: number }
export interface Data {
  settings: Settings
  days: Record<string, Day>
  keys: Record<string, KeyStat>
  mouse: number
  bestStreak: number
  timed: Record<string, TimedBest>
  levels: Record<string, LevelBest>
  freeText: string | null
}

const KEY = 'keyflow:v1'
export const defaults = (): Data => ({
  settings: {
    lang: detectLang(), theme: 'dark', kbSize: '75', showKeyboard: true, noMouse: false, fontSize: 18, mode: 'teach', timedSecs: 60, timedLevels: [1, 2, 3],
    profile: 'vscode', custom: {}, modMap: { ...IDENTITY }, tabOut: false, disableArrows: false,
    caps: 'mac', swapped: false,
  },
  days: {}, keys: {}, mouse: 0, bestStreak: 0, timed: {}, levels: {}, freeText: null,
})

function load(): Data {
  const d = defaults()
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (raw && typeof raw === 'object') return { ...d, ...raw, settings: { ...d.settings, ...raw.settings } }
  } catch { /* Use the defaults when data is corrupt or storage is unavailable */ }
  return d
}

let data = load()
setLang(data.settings.lang)
let writable = true
const subs = new Set<() => void>()
export function update(f: (d: Data) => Partial<Data>) {
  data = { ...data, ...f(data) }
  setLang(data.settings.lang)
  try { localStorage.setItem(KEY, JSON.stringify(data)); writable = true } catch { writable = false }
  subs.forEach(s => s())
}
export const getData = () => data
/** Replaces all data with a backup; keepSettings keeps this device's settings */
export function replaceData(next: Data, keepSettings: boolean) {
  flushActivity()
  update(d => ({ ...next, settings: keepSettings ? d.settings : next.settings }))
}
export const isWritable = () => writable
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useData = () => useSyncExternalStore(subscribe, getData)
export const setSettings = (p: Partial<Settings>) => update(d => ({ settings: { ...d.settings, ...p } }))
export const resetStats = () => update(() => { const { settings: _s, freeText: _f, ...rest } = defaults(); return rest })
// Sync when another tab writes, so tabs do not overwrite each other
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === KEY) { data = load(); setLang(data.settings.lang); subs.forEach(s => s()) } })

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const bump = (d: Data, p: Partial<Day>): Data['days'] => {
  const k = dayKey(), o = d.days[k] ?? { ms: 0, done: 0, ok: 0, err: 0 }
  return { ...d.days, [k]: { ms: o.ms + (p.ms ?? 0), done: o.done + (p.done ?? 0), ok: o.ok + (p.ok ?? 0), err: o.err + (p.err ?? 0) } }
}
const bumpKey = (d: Data, id: string, p: Partial<KeyStat>) => {
  const o = d.keys[id] ?? { ok: 0, err: 0, rt: 0, rtN: 0 }
  return { ...d.keys, [id]: { ok: o.ok + (p.ok ?? 0), err: o.err + (p.err ?? 0), rt: o.rt + (p.rt ?? 0), rtN: o.rtN + (p.rtN ?? 0) } }
}

let lastActive = 0
/** Accumulates practice time from key presses; idle time beyond 10 seconds is not counted */
export function recordActivity(now = Date.now()) {
  const gap = now - lastActive
  lastActive = now
  if (gap > 0 && gap <= 10_000) pendingMs += gap
  if (pendingMs >= 5000) flushActivity()
}
let pendingMs = 0
export function flushActivity() {
  if (!pendingMs) return
  const ms = pendingMs
  pendingMs = 0
  update(d => ({ days: bump(d, { ms }) }))
}
export const RT_CAP = 10_000
export function recordPass(used: Map<string, number>, trainable: (id: string) => boolean, streak: number) {
  update(d => {
    let keys = d.keys
    for (const [id, rt] of used) if (trainable(id)) keys = bumpKey({ ...d, keys }, id, { ok: 1, rt: Math.min(rt, RT_CAP), rtN: 1 })
    return { keys, days: bump(d, { done: 1, ok: 1 }), bestStreak: Math.max(d.bestStreak, streak) }
  })
}
/** A null id is a mistake not tied to a shortcut, such as using the mouse */
export const recordError = (id: string | null) => update(d => ({ keys: id ? bumpKey(d, id, { err: 1 }) : d.keys, days: bump(d, { err: 1 }) }))
export const recordMouse = () => update(d => ({ mouse: d.mouse + 1 }))

export function totals(d: Data) {
  const t = { ms: 0, done: 0, ok: 0, err: 0 }
  for (const x of Object.values(d.days)) { t.ms += x.ms; t.done += x.done; t.ok += x.ok; t.err += x.err }
  let rt = 0, n = 0
  for (const k of Object.values(d.keys)) { rt += k.rt; n += k.rtN }
  return { ...t, accuracy: t.ok + t.err ? t.ok / (t.ok + t.err) : null, avgRt: n ? rt / n : null }
}
/** Practice streak in days: counted from yesterday if there is no practice today yet */
export function dayStreak(days: Data['days'], today = new Date()) {
  const cur = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12)
  const on = () => (days[dayKey(cur)]?.done ?? 0) > 0
  if (!on()) cur.setDate(cur.getDate() - 1)
  let n = 0
  while (on()) { n++; cur.setDate(cur.getDate() - 1) }
  return n
}
