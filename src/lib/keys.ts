import type { Msg } from './i18n'
import { BINDABLE, SHORTCUTS, byId, type ProfileId, type Shortcut } from './shortcuts'

export type Mod = 'Ctrl' | 'Alt' | 'Meta'
export type ModMap = Record<Mod, Mod> // Physical key → logical key
export const IDENTITY: ModMap = { Ctrl: 'Ctrl', Alt: 'Alt', Meta: 'Meta' }

export interface KeyConfig {
  profile: ProfileId
  custom: Record<string, string>
  modMap: ModMap
  tabOut: boolean
  disableArrows: boolean
  caps: 'mac' | 'win'
  /** A keyboard with Windows key caps, with Option / Command already swapped in macOS System Settings */
  swapped: boolean
}

export interface KeyLike { key: string; code: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey: boolean }

export const isModifier = (k: string) => ['Control', 'Alt', 'Meta', 'Shift', 'CapsLock', 'Fn', 'FnLock'].includes(k)

function baseKey(e: KeyLike) {
  if (/^[a-z]$/i.test(e.key)) return e.key.toUpperCase()
  const m = /^(?:Key|Digit)(.)$/.exec(e.code)
  if (m) return m[1]
  if (e.code === 'NumpadEnter') return 'Enter'
  return e.code || e.key
}

/** Normalizes a keyboard event to a logical combo: Ctrl+Alt+Shift+Meta+Base */
export function comboOf(e: KeyLike, map: ModMap = IDENTITY) {
  const on = new Set<Mod>()
  if (e.ctrlKey) on.add(map.Ctrl)
  if (e.altKey) on.add(map.Alt)
  if (e.metaKey) on.add(map.Meta)
  return [on.has('Ctrl') && 'Ctrl', on.has('Alt') && 'Alt', e.shiftKey && 'Shift', on.has('Meta') && 'Meta', baseKey(e)].filter(Boolean).join('+')
}

export const isPrintable = (e: KeyLike, map: ModMap) => {
  if ([...e.key].length !== 1) return false
  // Native events cannot be spread (their properties live on the prototype), so check the logical modifiers one by one
  const has = (m: Mod) => (e.ctrlKey && map.Ctrl === m) || (e.altKey && map.Alt === m) || (e.metaKey && map.Meta === m)
  return !has('Ctrl') && !has('Meta')
}

const ENV = { macos: 0, vscode: 1, leetcode: 2 } as const

export function isAvailable(id: string, c: KeyConfig) {
  if (id === 'tabout') return c.tabOut
  if (c.disableArrows && /^shift-(left|right|up|down)$/.test(id)) return false
  // When bindings clash only the first one works and the rest are unavailable, so no impossible task is dealt
  if (c.profile === 'custom') { const b = bindingOf(id, c); return !b || SHORTCUTS.find(s => s.id !== 'tabout' && bindingOf(s.id, c) === b)?.id === id }
  const e = byId[id].env[ENV[c.profile]]
  return e === 'native' || e === 'sim'
}

export function bindingOf(id: string, c: KeyConfig) {
  return (c.profile === 'custom' && c.custom[id]) || byId[id]?.combo
}

/** The editor command a shortcut maps to in this profile */
export function commandOf(id: string, c: KeyConfig) {
  if (c.profile === 'macos') {
    if (id === 'cmd-left') return 'cursorLineStart'
    if (id === 'cmd-shift-left') return 'cursorLineStartSelect'
  }
  return byId[id].cmd
}

/** Combo → shortcut; closerAhead decides whether Tab means TabOut */
export function resolve(combo: string, c: KeyConfig, closerAhead: boolean): Shortcut | null {
  if (combo === 'Tab' && c.tabOut && closerAhead) return byId.tabout
  let base: Shortcut | null = null
  for (const s of SHORTCUTS) {
    if (!s.combo || s.id === 'tabout' || bindingOf(s.id, c) !== combo || !isAvailable2(s.id, c)) continue
    if (s.level > 0) return s
    base = s
  }
  return base
}
// Resolving must ignore the "disable arrow keys" setting, or no specific hint could be given
const isAvailable2 = (id: string, c: KeyConfig) => isAvailable(id, { ...c, disableArrows: false })

export function conflicts(c: KeyConfig): Record<string, string[]> {
  const by: Record<string, string[]> = {}
  for (const s of BINDABLE) (by[bindingOf(s.id, c)] ??= []).push(s.id)
  const out: Record<string, string[]> = {}
  for (const ids of Object.values(by)) if (ids.length > 1) for (const i of ids) out[i] = ids.filter(x => x !== i)
  return out
}

/** Combos taken by the browser or the system that a web page cannot intercept */
export const RESERVED: Record<string, Msg> = {
  'Meta+T': 'New browser tab', 'Meta+N': 'New browser window', 'Meta+W': 'Close browser tab', 'Meta+Q': 'Quit browser',
  'Shift+Meta+N': 'New incognito window', 'Shift+Meta+T': 'Reopen closed tab', 'Shift+Meta+W': 'Close window', 'Meta+Tab': 'Switch apps', 'Meta+Space': 'Spotlight', 'Ctrl+Space': 'Switch input source',
  'Meta+H': 'Hide window', 'Meta+M': 'Minimize window', 'Meta+Backquote': 'Switch windows',
  'Ctrl+ArrowLeft': 'Switch desktops', 'Ctrl+ArrowRight': 'Switch desktops', 'Ctrl+ArrowUp': 'Mission Control', 'Ctrl+ArrowDown': 'Application windows',
  'Ctrl+Tab': 'Switch tabs', 'Ctrl+Shift+Tab': 'Switch tabs', 'Shift+Meta+3': 'Screenshot', 'Shift+Meta+4': 'Screenshot', 'Shift+Meta+5': 'Screenshot',
  Escape: 'the exit key on this site', 'Shift+Meta+Q': 'Log out',
}
/** Combos still left to the browser during practice (by physical modifier) */
export const isBrowserKey = (e: KeyLike) => e.metaKey && !e.ctrlKey &&
  (/^[rtnwqlhm0-9,=+-]$/i.test(e.key) || (e.altKey && ['KeyI', 'KeyJ'].includes(e.code)) || e.code === 'Backquote' || e.code === 'Tab' || e.code === 'Space')
export const isClipboardKey = (e: KeyLike) => e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && /^[cvx]$/i.test(e.key)

// ---------- Display ----------
const BASE_LABEL: Record<string, string> = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Backslash: '\\', Slash: '/', Backspace: 'Backspace', Period: '.', Comma: ',',
  Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Escape: 'Esc',
}
export function modLabel(m: Mod | 'Shift', c: Pick<KeyConfig, 'caps' | 'swapped'>) {
  if (m === 'Shift' || m === 'Ctrl') return m
  if (c.caps === 'mac') return m === 'Alt' ? 'Option' : 'Cmd'
  return (m === 'Alt') !== c.swapped ? 'Alt' : 'Win'
}
const physical = (m: Mod, map: ModMap) => (Object.keys(map) as Mod[]).find(k => map[k] === m) ?? m

/** Logical combo → the key caps the user should press */
export function capsOf(combo: string, c: KeyConfig): string[] {
  const ps = combo.split('+')
  // Conventional order: Cmd + Shift + K, with Shift next to the main key
  if (ps.includes('Shift')) { ps.splice(ps.indexOf('Shift'), 1); ps.splice(ps.length - 1, 0, 'Shift') }
  return ps.map(p => p === 'Shift' ? p : p === 'Ctrl' || p === 'Alt' || p === 'Meta' ? modLabel(physical(p, c.modMap), c) : BASE_LABEL[p] ?? p)
}
/** Replaces Ctrl / Option / Cmd in descriptions with the names on the user's keyboard. real: describes the real environment and ignores mappings that only apply on this site */
export function capsText(text: string, c: Pick<KeyConfig, 'caps' | 'swapped' | 'modMap'>, real = false) {
  const mods = { Ctrl: 'Ctrl', Option: 'Alt', Cmd: 'Meta' } as const
  return text.replace(/\b(Ctrl|Option|Cmd)\b/g, w => modLabel(physical(mods[w as keyof typeof mods], real ? IDENTITY : c.modMap), c))
}
const SHIFTED: Record<string, string> = { '(': '9', ')': '0', '{': '[', '}': ']', '"': "'", ':': ';', '<': ',', '>': '.', '?': '/', '|': '\\', _: '-', '+': '=', '*': '8', '&': '7', '^': '6', '%': '5', $: '4', '#': '3', '@': '2', '!': '1', '~': '`' }
const CODE: Record<string, string> = Object.fromEntries(Object.entries(BASE_LABEL).map(([k, v]) => [v, k]))
function codeOf(base: string) {
  if (/^[A-Z]$/.test(base)) return 'Key' + base
  if (/^\d$/.test(base)) return 'Digit' + base
  return base
}
/** Logical combo → physical key codes, for keyboard highlighting */
export function codesOf(combo: string, map: ModMap): string[] {
  return combo ? combo.split('+').map(p => p === 'Shift' ? 'ShiftLeft' : p === 'Ctrl' ? { Ctrl: 'ControlLeft', Alt: 'AltLeft', Meta: 'MetaLeft' }[physical('Ctrl', map)]
    : p === 'Alt' ? { Ctrl: 'ControlLeft', Alt: 'AltLeft', Meta: 'MetaLeft' }[physical('Alt', map)]
    : p === 'Meta' ? { Ctrl: 'ControlLeft', Alt: 'AltLeft', Meta: 'MetaLeft' }[physical('Meta', map)] : codeOf(p)) : []
}
export function charCodes(ch: string): string[] {
  if (ch === ' ') return ['Space']
  if (/[a-z]/i.test(ch)) return [...(ch !== ch.toLowerCase() ? ['ShiftLeft'] : []), 'Key' + ch.toUpperCase()]
  if (SHIFTED[ch]) return ['ShiftLeft', ...charCodes(SHIFTED[ch])]
  return [/\d/.test(ch) ? 'Digit' + ch : CODE[ch] ?? ch]
}
