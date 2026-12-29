import { t } from '../lib/i18n'
import { useCallback, useRef, useState } from 'react'
import type { KeyConfig } from '../lib/keys'
import { Combo, Kbd, cx } from './ui'

export interface Entry { id: number; combo?: string; text?: string; name: string; held: number }
type Input = { combo?: string; text?: string; name: string; repeat: boolean }

/** Recent keys. Repeats from holding a key are merged into one entry with its own count */
export function useKeyLog(_c: KeyConfig, max = 5) {
  const [entries, set] = useState<Entry[]>([])
  const id = useRef(0)
  const push = useCallback((e: Input) => set(list => {
    const last = list[0]
    if (e.repeat && last && last.combo === e.combo && (e.combo || last.text?.endsWith(e.text!))) return [{ ...last, held: last.held + 1 }, ...list.slice(1)]
    // Merge consecutive typed characters into one entry
    if (e.text && last?.text) return [{ ...last, text: (last.text + e.text).slice(-16), held: 0 }, ...list.slice(1)]
    return [{ id: ++id.current, combo: e.combo, text: e.text, name: e.name, held: 0 }, ...list].slice(0, max)
  }), [max])
  return { entries, push }
}

export const EntryKeys = ({ e, config, small }: { e: Entry; config: KeyConfig; small?: boolean }) => <>
  {e.combo ? <Combo combo={e.combo} config={config} small={small} /> : <Kbd small={small}>{e.text === ' ' ? 'Space' : e.text}</Kbd>}
  {e.held > 0 && <span className="text-xs text-muted">{t('held ×{n}', { n: e.held })}</span>}
</>

export function KeyLog({ entries, config }: { entries: Entry[]; config: KeyConfig }) {
  return <div className="flex shrink-0 items-center gap-3" aria-label={t('Recent keys')} data-testid="keylog">
    {entries.length === 0 && <span className="text-xs text-muted">{t('Your keys appear here')}</span>}
    {[...entries].slice(0, 4).reverse().map((e, i, all) => <span key={e.id} className={cx('flex items-center gap-1.5 transition-opacity', i === all.length - 1 ? 'rise' : 'opacity-40')}><EntryKeys e={e} config={config} small={i !== all.length - 1} /></span>)}
  </div>
}
