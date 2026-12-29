import { t } from '../lib/i18n'
import { ArrowRight, Check } from 'lucide-react'
import { Suspense, lazy, useEffect, useState } from 'react'
import type { Result } from '../components/Practice'
import { Summary } from '../components/Summary'
import { Combo, Kbd, Page, Segmented, Toggle, cx, pct, sec } from '../components/ui'
import { bindingOf, capsText, isAvailable } from '../lib/keys'
import { LEVELS, focusesOf } from '../lib/problems'
import { PROFILES, TRAINABLE } from '../lib/shortcuts'
import { setSettings, update, useData } from '../lib/store'

const Practice = lazy(() => import('../components/Practice'))
const ROUND = 20
export const CLEAR = 0.8

export function Levels() {
  const { settings: s, levels } = useData()
  const [run, setRun] = useState<{ level: number; id: number } | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const usable = (n: number) => focusesOf(n, s).length > 0
  const start = (level: number) => { setResult(null); setRun({ level, id: Date.now() }) }

  useEffect(() => {
    if (run) return
    const f = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !/^[1-7]$/.test(e.key) || !usable(+e.key)) return
      e.preventDefault(); start(+e.key)
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })

  if (run && result) {
    const next = LEVELS.find(l => l.n > run.level && usable(l.n))
    return <Summary title={`Level ${run.level} ${t(LEVELS[run.level - 1].name)}`} result={result}
      note={result.accuracy >= CLEAR ? t('Level cleared.') : t('Reach {p} accuracy to clear this level.', { p: pct(CLEAR) })}
      actions={[...(next && result.accuracy >= CLEAR ? [{ label: t('Next: {name}', { name: t(next.name) }), run: () => start(next.n) }] : []), { label: t('Play again'), run: () => start(run.level) }, { label: t('Back to levels'), run: () => { setRun(null); setResult(null) } }]} />
  }
  if (run) return <Suspense fallback={<p className="p-10 text-center text-muted">{t('Loading editor…')}</p>}>
    <Practice key={run.id} label={`Level ${run.level} ${t(LEVELS[run.level - 1].name)}`} levels={[run.level]} mode={s.mode} count={ROUND} onExit={() => setRun(null)}
      onDone={r => {
        update(d => { const o = d.levels[run.level], better = !o || r.accuracy > o.accuracy || (r.accuracy === o.accuracy && (r.avgRt ?? Infinity) < o.avgRt)
          return { levels: { ...d.levels, [run.level]: { accuracy: better ? r.accuracy : o.accuracy, avgRt: better ? r.avgRt ?? 0 : o.avgRt, rounds: (o?.rounds ?? 0) + 1 } } } })
        setResult(r)
      }} /></Suspense>

  return <Page title={t('Levels')} desc={t('{n} random tasks per round. Press a number key to start.', { n: ROUND })}>
    <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
      <Segmented label={t('Practice mode')} value={s.mode} onChange={mode => setSettings({ mode })} options={[{ value: 'teach', label: t('Guided') }, { value: 'muscle', label: t('Muscle memory') }]} />
      <Toggle on={s.noMouse} onChange={noMouse => setSettings({ noMouse })} label={t('No-mouse challenge')} />
      <Toggle on={s.disableArrows} onChange={disableArrows => setSettings({ disableArrows })} label={t('Disable arrow keys')} />
    </div>
    <p className="mt-3 text-muted">{s.mode === 'teach' ? t('Shows the shortcut, what it does and how to remember it. No time limit.') : t('Shows only the task and target. Hints fade in after 3 seconds without a key press, and shortcuts you miss come back more often.')}</p>
    <ol className="mt-8 border-t border-line">
      {LEVELS.map(l => {
        const best = levels[l.n], ok = usable(l.n), keys = TRAINABLE.filter(k => k.level === l.n && k.combo && k.id !== 'tabout' && isAvailable(k.id, s))
        return <li key={l.n} className="border-b border-line">
          <button type="button" disabled={!ok} onClick={() => start(l.n)} className="group flex w-full items-center gap-5 px-3 py-4 text-left transition-colors enabled:hover:bg-surface">
            <Kbd>{l.n}</Kbd>
            <span className="w-52 shrink-0"><span className="flex items-center gap-2 text-base font-semibold">{t(l.name)}{best && best.accuracy >= CLEAR && <Check size={16} className="text-accent" aria-label={t('Cleared')} />}</span><span className="block text-xs text-muted">{t(l.desc)}</span></span>
            <span className="hidden min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1.5 md:flex">
              {ok ? keys.length ? keys.slice(0, 6).map(k => <Combo key={k.id} combo={bindingOf(k.id, s)} config={s} small />) : <span className="text-xs text-muted">{l.n === 6 ? capsText(t('Typing closing brackets, Ctrl + F / B / E'), s) : t('10 topics, including arrays, hash maps, two pointers and binary search')}</span>
                : <span className="text-xs text-muted">{t('The {name} profile has no shortcuts for this level. Switch profiles in Settings.', { name: t(PROFILES.find(p => p.id === s.profile)!.name) })}</span>}
              {keys.length > 6 && <span className="text-xs text-muted">{t('{n} in total', { n: keys.length })}</span>}
            </span>
            <span className="ml-auto w-32 shrink-0 text-right text-xs text-muted tabular-nums">{best ? <>{t('Best {p}', { p: pct(best.accuracy) })}<br />{sec(best.avgRt)}</> : t('Not started')}</span>
            <ArrowRight size={16} className={cx('shrink-0 text-muted', ok && 'group-hover:text-accent')} />
          </button>
        </li>
      })}
    </ol>
  </Page>
}
