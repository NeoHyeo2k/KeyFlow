import { useEffect, useState, type CSSProperties } from 'react'
import { modLabel, type KeyConfig } from '../lib/keys'
import { cx } from './ui'

type K = [code: string, label: string, w?: number]
const row = (s: string): K[] => s.split(' ').map(c => (/^[A-Z]$/.test(c) ? ['Key' + c, c] : ['Digit' + c, c]))
const FN: K[] = Array.from({ length: 12 }, (_, i) => ['F' + (i + 1), 'F' + (i + 1)])

/** Every row adds up to the same width: 16u for 75%, 15u for the main block of the full-size board */
function main(c: Pick<KeyConfig, 'caps' | 'swapped'>, full: boolean): K[][] {
  const mac = c.caps === 'mac'
  const mods = (side: 'Left' | 'Right', w: [number, number]): K[] => {
    const alt: K = ['Alt' + side, modLabel('Alt', c), w[0]], meta: K = ['Meta' + side, modLabel('Meta', c), w[1]]
    // Mac key caps: Option outside, Cmd next to Space; Windows key caps: Win outside, Alt next to Space
    const nearMeta = mac || c.swapped
    const pair = nearMeta ? [alt, meta] : [meta, alt]
    return side === 'Left' ? pair : pair.reverse()
  }
  const x = (k: K): K[] => (full ? [] : [k])
  return [
    [['Escape', 'Esc'], ...FN, ...(full ? [['F13', 'F13'], ['F14', 'F14']] as K[] : [['F13', 'F13'], ['Insert', 'Ins'], ['Delete', 'Del']] as K[])],
    [['Backquote', '`'], ...row('1 2 3 4 5 6 7 8 9 0'), ['Minus', '-'], ['Equal', '='], ['Backspace', 'Backspace', 2], ...x(['Home', 'Home'])],
    [['Tab', 'Tab', 1.5], ...row('Q W E R T Y U I O P'), ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5], ...x(['PageUp', 'PgUp'])],
    [['CapsLock', 'Caps', 1.75], ...row('A S D F G H J K L'), ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter', 2.25], ...x(['PageDown', 'PgDn'])],
    [['ShiftLeft', 'Shift', 2.25], ...row('Z X C V B N M'), ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Shift', full ? 2.75 : 1.75], ...(full ? [] : [['ArrowUp', '↑'], ['End', 'End']] as K[])],
    [['ControlLeft', 'Ctrl', 1.25], ...mods('Left', [1.25, 1.25]), ['Space', '', full ? 6.25 : 6.25], ...(full
      ? [...mods('Right', [1.5, 1.5]), ['ControlRight', 'Ctrl', 2]] as K[]
      : [...mods('Right', [1, 1]), ['ControlRight', 'Ctrl', 1], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']] as K[])],
  ]
}
const gap: K = ['', '']
const NAV: K[][] = [[['PrintScreen', 'PrtSc'], ['ScrollLock', 'ScrLk'], ['Pause', 'Pause']], [['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp']], [['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn']],
  [gap, gap, gap], [gap, ['ArrowUp', '↑'], gap], [['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']]]
const np = (s: string): K[] => [...s].map(d => ['Numpad' + d, d])
const PAD: K[][] = [[gap, gap, gap, gap], [['NumLock', 'Num'], ['NumpadEqual', '='], ['NumpadDivide', '/'], ['NumpadMultiply', '*']], [...np('789'), ['NumpadSubtract', '-']],
  [...np('456'), ['NumpadAdd', '+']], [...np('123'), ['NumpadEnter', '↵']], [['Numpad0', '0', 3], ['NumpadDecimal', '.']]]

/** Physical keys currently held down. Listens only, never intercepts */
export function usePressed(enabled = true) {
  const [down, setDown] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (!enabled) return
    const on = (e: KeyboardEvent) => { if (!e.repeat) setDown(s => new Set(s).add(e.code)) }
    // On macOS other keys fire no keyup while Cmd is held, so clear everything when Cmd is released
    const off = (e: KeyboardEvent) => setDown(s => { if (e.key === 'Meta') return new Set(); const n = new Set(s); n.delete(e.code); return n })
    const clear = () => setDown(new Set())
    window.addEventListener('keydown', on, true); window.addEventListener('keyup', off, true); window.addEventListener('blur', clear)
    return () => { window.removeEventListener('keydown', on, true); window.removeEventListener('keyup', off, true); window.removeEventListener('blur', clear) }
  }, [enabled])
  return down
}

export function Keyboard({ config, size, hint, live = true, paint, onHover }: {
  config: KeyConfig; size: '75' | 'full'; hint?: string[]; live?: boolean
  paint?: (code: string) => CSSProperties | undefined; onHover?: (code: string | null, el?: HTMLElement) => void
}) {
  const down = usePressed(live)
  const full = size === 'full'
  const block = (rows: K[][], units: number) => <div style={{ flex: units }} className="flex min-w-0 flex-col gap-1">
    {rows.map((r, i) => <div key={i} className="flex gap-1">
      {r.map(([code, label, w = 1], j) => code
        ? <div key={code + j} data-code={code} data-down={down.has(code) || undefined} data-hint={hint?.includes(code) || undefined} style={{ flex: `${w} 1 0`, ...paint?.(code) }}
            onPointerEnter={onHover && (e => onHover(code, e.currentTarget))} onPointerLeave={onHover && (() => onHover(null))}
            className={cx('flex h-8 min-w-0 items-center justify-center overflow-hidden rounded-md border text-xs transition-colors duration-75',
              down.has(code) ? 'border-accent bg-accent font-semibold text-accent-ink' : hint?.includes(code) ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line bg-surface text-muted')}>{label}</div>
        : <div key={j} style={{ flex: `${w} 1 0` }} className="h-8" />)}
    </div>)}
  </div>
  return <div className={cx('mx-auto flex w-full gap-3 select-none', full ? 'max-w-[1080px]' : 'max-w-[800px]')} data-testid="keyboard">
    {block(main(config, full), full ? 15 : 16)}{full && block(NAV, 3)}{full && block(PAD, 4)}
  </div>
}
