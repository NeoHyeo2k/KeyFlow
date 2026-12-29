import { t } from '../lib/i18n'
import type { ComponentProps, ReactNode } from 'react'
import { capsOf, type KeyConfig } from '../lib/keys'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export const pct = (x: number | null) => (x === null ? '—' : Math.round(x * 100) + '%')
export const sec = (ms: number | null) => (ms === null ? '—' : t('{n} s', { n: (ms / 1000).toFixed(2) }))
export function duration(ms: number) {
  const m = Math.floor(ms / 60000)
  return m >= 60 ? t('{h} h {m} min', { h: Math.floor(m / 60), m: m % 60 }) : m ? t('{n} min', { n: m }) : t('{n} s', { n: Math.round(ms / 1000) })
}

export function Button({ kind = 'plain', className, ...p }: ComponentProps<'button'> & { kind?: 'plain' | 'primary' | 'quiet' | 'danger' }) {
  return <button type="button" {...p} className={cx('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 transition-colors',
    kind === 'primary' && 'bg-accent font-semibold text-accent-ink hover:opacity-90', kind === 'plain' && 'border border-line bg-surface hover:bg-raised',
    kind === 'quiet' && 'text-muted hover:bg-raised hover:text-ink', kind === 'danger' && 'border border-bad text-bad hover:bg-bad-soft', className)} />
}

export function Kbd({ children, small }: { children: ReactNode; small?: boolean }) {
  return <kbd className={cx('inline-flex items-center justify-center rounded-md border border-b-2 border-line bg-raised font-mono text-ink', small ? 'h-5 min-w-5 px-1.5 text-xs' : 'h-7 min-w-7 px-2 text-sm')}>{children}</kbd>
}
export function Combo({ combo, config, small }: { combo: string; config: KeyConfig; small?: boolean }) {
  return <span className="inline-flex items-center gap-1">{capsOf(combo, config).map((c, i) => <Kbd key={i} small={small}>{c}</Kbd>)}</span>
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="inline-flex rounded-lg bg-raised p-1">
    {options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
      className={cx('whitespace-nowrap rounded-md px-3 py-1 transition-colors', o.value === value ? 'bg-accent text-accent-ink font-semibold' : 'text-muted hover:text-ink')}>{o.label}</button>)}
  </div>
}

export function Toggle({ on, onChange, label, desc }: { on: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-center gap-3 text-left">
    <span className={cx('relative h-5 w-9 shrink-0 rounded-full transition-colors', on ? 'bg-accent' : 'bg-line')}><span className={cx('absolute top-0.5 h-4 w-4 rounded-full transition-all', on ? 'left-4.5 bg-accent-ink' : 'left-0.5 bg-muted')} /></span>
    <span><span className="block">{label}</span>{desc && <span className="block text-xs text-muted">{desc}</span>}</span>
  </button>
}

/** Renders `code` as code elements */
export const Rich = ({ text }: { text: string }) => <>{text.split('`').map((s, i) => (i % 2 ? <code key={i}>{s}</code> : s))}</>

export function Page({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return <main className="rise mx-auto w-full max-w-5xl px-6 py-10">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {desc && <p className="mt-1 text-muted">{desc}</p>}
    {children}
  </main>
}
