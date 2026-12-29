import { t } from './i18n'
import { IDENTITY, RESERVED, type Mod, type ModMap } from './keys'
import { BINDABLE, byId } from './shortcuts'
import { defaults, type Data } from './store'

const PREFIX = 'KEYFLOW1-'
const MAX_BYTES = 5 * 1024 * 1024 // Decompression limit: about the capacity of localStorage, and keeps a malicious code from exhausting memory

export class BackupError extends Error {}

async function pipe(bytes: Uint8Array<ArrayBuffer>, codec: CompressionStream | DecompressionStream) {
  const reader = new Blob([bytes]).stream().pipeThrough(codec).getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) { void reader.cancel(); throw new BackupError(t('This backup is too large to import')) }
    parts.push(value)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

/** Data → copyable backup code. The gzip checksum catches incomplete or altered copies */
export async function encodeBackup(d: Data) {
  const z = await pipe(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream('gzip'))
  let bin = ''
  for (let i = 0; i < z.length; i += 0x8000) bin += String.fromCharCode(...z.subarray(i, i + 0x8000))
  return PREFIX + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function decodeBackup(code: string): Promise<Data> {
  const s = code.replace(/\s/g, '') // Chat and mail apps may insert line breaks
  if (!s) throw new BackupError(t('Paste a backup code first'))
  if (!s.startsWith(PREFIX)) throw new BackupError(t('This is not a KeyFlow backup code. It should start with {x}', { x: PREFIX }))
  let raw: unknown
  try {
    const bin = atob(s.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'))
    raw = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(bin, c => c.charCodeAt(0)), new DecompressionStream('gzip'))))
  } catch (e) {
    if (e instanceof BackupError) throw e
    throw new BackupError(t('The backup code is incomplete or damaged. Copy the whole code again.'))
  }
  if (!isObj(raw) || !isObj(raw.days) || !isObj(raw.settings)) throw new BackupError(t('The backup code contains no recognizable data'))
  return clean(raw)
}

// ---------- Cleaning: accept only known fields and sane values, use defaults for the rest ----------
type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown, max = Number.MAX_SAFE_INTEGER) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.min(x, max) : 0)
const count = (x: unknown) => Math.floor(num(x))
const one = <T,>(x: unknown, allowed: readonly T[], fallback: T) => (allowed.includes(x as T) ? (x as T) : fallback)
const bool = (x: unknown, fallback: boolean) => (typeof x === 'boolean' ? x : fallback)
function records<T>(x: unknown, valid: (k: string) => boolean, f: (v: Obj) => T): Record<string, T> {
  return isObj(x) ? Object.fromEntries(Object.entries(x).flatMap(([k, v]) => (valid(k) && isObj(v) ? [[k, f(v)]] : []))) : {}
}
const isDay = (k: unknown): k is string => typeof k === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(k)

function clean(r: Obj): Data {
  const d = defaults(), s = r.settings as Obj, b = d.settings
  const mods: Mod[] = ['Ctrl', 'Alt', 'Meta']
  const m = isObj(s.modMap) ? s.modMap : {}
  const modMap = mods.every(k => mods.includes(m[k] as Mod)) && new Set(mods.map(k => m[k])).size === 3 ? ({ Ctrl: m.Ctrl, Alt: m.Alt, Meta: m.Meta } as ModMap) : { ...IDENTITY }
  const custom = isObj(s.custom) ? Object.fromEntries(Object.entries(s.custom).filter((e): e is [string, string] =>
    BINDABLE.some(x => x.id === e[0]) && typeof e[1] === 'string' && /^(?:(?:Ctrl|Alt|Shift|Meta)\+){1,4}[A-Za-z0-9]{1,20}$/.test(e[1]) && !RESERVED[e[1]])) : {}
  const levels = Array.isArray(s.timedLevels) ? [1, 2, 3, 4, 5, 6].filter(n => (s.timedLevels as unknown[]).includes(n)) : b.timedLevels
  return {
    settings: {
      lang: one(s.lang, ['zh', 'en'], b.lang), theme: one(s.theme, ['dark', 'light'], b.theme), kbSize: one(s.kbSize, ['75', 'full'], b.kbSize), showKeyboard: bool(s.showKeyboard, b.showKeyboard),
      noMouse: bool(s.noMouse, b.noMouse), fontSize: one(s.fontSize, [14, 16, 18, 20, 22], b.fontSize), mode: one(s.mode, ['teach', 'muscle'], b.mode),
      timedSecs: one(s.timedSecs, [30, 60, 120], b.timedSecs), timedLevels: levels, profile: one(s.profile, ['macos', 'vscode', 'leetcode', 'custom'], b.profile),
      custom, modMap, tabOut: bool(s.tabOut, b.tabOut), disableArrows: bool(s.disableArrows, b.disableArrows), caps: one(s.caps, ['mac', 'win'], b.caps), swapped: bool(s.swapped, b.swapped),
    },
    days: records(r.days, isDay, v => ({ ms: num(v.ms, 864e5), done: count(v.done), ok: count(v.ok), err: count(v.err) })),
    keys: records(r.keys, k => Object.hasOwn(byId, k), v => ({ ok: count(v.ok), err: count(v.err), rt: num(v.rt), rtN: count(v.rtN) })),
    mouse: count(r.mouse), bestStreak: count(r.bestStreak),
    timed: records(r.timed, k => ['30', '60', '120'].includes(k), v => ({ done: count(v.done), accuracy: num(v.accuracy, 1), avgRt: num(v.avgRt), date: isDay(v.date) ? v.date : '' })),
    levels: records(r.levels, k => /^[1-7]$/.test(k), v => ({ accuracy: num(v.accuracy, 1), avgRt: num(v.avgRt), rounds: count(v.rounds) })),
    freeText: typeof r.freeText === 'string' ? r.freeText : null,
  }
}
