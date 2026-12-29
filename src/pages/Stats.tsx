import { t } from '../lib/i18n'
import { useMemo, useState } from 'react'
import { Keyboard } from '../components/Keyboard'
import { Button, Combo, Page, Segmented, duration, pct, sec } from '../components/ui'
import { mastery } from '../lib/adaptive'
import { bindingOf, codesOf } from '../lib/keys'
import { LEVELS } from '../lib/problems'
import { TRAINABLE, byId } from '../lib/shortcuts'
import { dayKey, dayStreak, resetStats, totals, useData, type Data } from '../lib/store'
import { Bests } from './Timed'

interface Tip { x: number; y: number; title: string; lines: string[] }
const Scale = ({ lo, hi }: { lo: string; hi: string }) => <span className="flex items-center gap-1.5 text-xs text-muted">{lo}{['var(--raised)', 'var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'].map(c => <i key={c} className="h-3 w-3 rounded-sm" style={{ background: c }} />)}{hi}</span>
const at = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top } }

export function Stats() {
  const d = useData(), { settings: s } = d
  const sum = totals(d), today = d.days[dayKey()]
  const [tip, setTip] = useState<Tip | null>(null)
  const [metric, setMetric] = useState<'done' | 'ms'>('done')
  const [confirm, setConfirm] = useState(false)

  const rows = TRAINABLE.map(k => ({ k, st: d.keys[k.id], m: mastery(d.keys[k.id]) })).filter(r => r.m !== null).sort((a, b) => a.m! - b.m!)
  const worst = TRAINABLE.map(k => ({ k, st: d.keys[k.id] })).filter(r => r.st?.err).sort((a, b) => b.st.err / (b.st.ok + b.st.err) - a.st.err / (a.st.ok + a.st.err) || b.st.err - a.st.err).slice(0, 5)
  const byCode = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const k of TRAINABLE) if (k.combo && d.keys[k.id]) for (const c of codesOf(bindingOf(k.id, s), s.modMap)) m.set(c, [...(m.get(c) ?? []), k.id])
    return m
  }, [d.keys, s])
  const codeMastery = (c: string) => { const ids = byCode.get(c); return ids ? ids.reduce((a, i) => a + mastery(d.keys[i])!, 0) / ids.length : null }

  const tiles: [string, string][] = [[t('Total completed'), t('{n} tasks', { n: sum.done })], [t('Accuracy'), pct(sum.accuracy)], [t('Avg. reaction'), sec(sum.avgRt)], [t('Day streak'), t('{n} days', { n: dayStreak(d.days) })],
    [t('Practiced today'), duration(today?.ms ?? 0)], [t('Total time'), duration(sum.ms)], [t('Best streak'), t('{n} tasks', { n: d.bestStreak })], [t('Mouse clicks'), t('{n} times', { n: d.mouse })]]

  return <Page title={t('Stats')} desc={t('Your data stays in this browser. You can export it under Data backup in Settings.')}>
    <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4" data-testid="tiles">{tiles.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>

    <div className="mt-12 flex flex-wrap items-center gap-4"><h2 className="text-base font-semibold">{t('Practice over the past year')}</h2>
      <Segmented label={t('Heatmap metric')} value={metric} onChange={setMetric} options={[{ value: 'done', label: t('Tasks') }, { value: 'ms', label: t('Practice time') }]} /><span className="ml-auto"><Scale lo={t('Less')} hi={t('More')} /></span></div>
    <Calendar days={d.days} metric={metric} onTip={setTip} />

    <div className="mt-12 flex items-center justify-between gap-4"><h2 className="text-base font-semibold">{t('Keyboard mastery')}</h2><Scale lo={t('No data / low')} hi={t('High')} /></div>
    <p className="mt-1 mb-4 text-muted">{t('Each key shows the average mastery of the shortcuts that use it. Mastery is 70% accuracy and 30% speed, scaled down below 10 uses.')}</p>
    <Keyboard config={s} size={s.kbSize} live={false} paint={c => { const m = codeMastery(c); if (m === null) return undefined
      const i = Math.min(4, Math.floor(m * 4) + 1); return { background: `var(--s${i})`, color: s.theme === 'dark' ? (i >= 3 ? '#0b2a1f' : '#e4e7ea') : i >= 4 ? '#fff' : '#1b2023', borderColor: 'transparent' } }}
      onHover={(c, el) => { const ids = c && byCode.get(c); setTip(ids && el ? { ...at(el), title: t('Average mastery {p}', { p: pct(codeMastery(c)) }), lines: ids.slice(0, 6).map(i => t('{a}: {b}', { a: t(byId[i].name), b: pct(mastery(d.keys[i])) })).concat(ids.length > 6 ? [t('and {n} more shortcuts', { n: ids.length - 6 })] : []) } : null) }} />

    <div className="mt-12"><h2 className="text-base font-semibold">{t('Most missed shortcuts')}</h2>
      {worst.length ? <ol className="mt-3 space-y-2">{worst.map(({ k, st }) => <li key={k.id} className="flex items-center gap-4"><span className="w-56">{k.combo ? <Combo combo={bindingOf(k.id, s)} config={s} /> : t('Typing')}</span><span className="flex-1">{t(k.name)}</span><span className="text-muted tabular-nums">{t('{p} error rate, {n} mistakes', { p: pct(st.err / (st.ok + st.err)), n: st.err })}</span></li>)}</ol> : <p className="mt-2 text-muted">{t('No mistakes recorded yet.')}</p>}</div>

    <div className="mt-12"><h2 className="text-base font-semibold">{t('Mastery by shortcut')}</h2>
      {rows.length ? <table className="mt-3 w-full text-left tabular-nums"><thead className="text-xs text-muted"><tr>{[t('Shortcut'), t('Action'), t('Uses'), t('Shortcut accuracy'), t('Avg. reaction'), t('Mastery')].map(h => <th key={h} className="border-b border-line py-2 font-normal">{h}</th>)}</tr></thead>
        <tbody>{rows.map(({ k, st, m }) => <tr key={k.id} className="border-b border-line"><td className="py-2">{k.combo ? <Combo combo={bindingOf(k.id, s)} config={s} small /> : <span className="text-muted">{t('Typing')}</span>}</td><td>{t(k.name)}</td><td>{st.ok + st.err}</td><td>{pct(st.ok / (st.ok + st.err))}</td><td>{sec(st.rtN ? st.rt / st.rtN : null)}</td>
          <td className="w-40"><span className="flex items-center gap-2"><span className="h-1.5 flex-1 rounded-full bg-raised"><span className="block h-full rounded-full bg-accent" style={{ width: pct(m) }} /></span><span className="w-10 text-right">{pct(m)}</span></span></td></tr>)}</tbody></table>
        : <p className="mt-2 text-muted">{t('Finish a few tasks to see your shortcuts here, weakest first.')}</p>}</div>

    <div className="mt-12"><h2 className="text-base font-semibold">{t('Timed bests')}</h2><Bests timed={d.timed} /></div>
    <div className="mt-12"><h2 className="text-base font-semibold">{t('Level bests')}</h2>
      <ul className="mt-3 grid gap-x-10 sm:grid-cols-2">{LEVELS.map(l => { const b = d.levels[l.n]; return <li key={l.n} className="flex justify-between border-b border-line py-2 tabular-nums"><span>{l.n}. {t(l.name)}</span><span className="text-muted">{b ? `${pct(b.accuracy)} · ${sec(b.avgRt)} · ${t('{n} rounds', { n: b.rounds })}` : t('Not started')}</span></li> })}</ul></div>

    <div className="mt-14 flex items-center gap-3">{confirm ? <><span>{t('This permanently deletes all practice records. Your settings are kept.')}</span><Button kind="danger" onClick={() => { resetStats(); setConfirm(false) }}>{t('Delete records')}</Button><Button autoFocus onClick={() => setConfirm(false)}>{t('Cancel')}</Button></> : <Button onClick={() => setConfirm(true)}>{t('Clear practice records')}</Button>}</div>
    {tip && <div role="tooltip" className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-raised px-3 py-2 text-xs shadow-lg" style={{ left: Math.max(110, Math.min(tip.x, innerWidth - 110)), top: tip.y - 8 }}><div className="font-semibold">{tip.title}</div>{tip.lines.map(l => <div key={l} className="whitespace-nowrap text-muted">{l}</div>)}</div>}
  </Page>
}

function Calendar({ days, metric, onTip }: { days: Data['days']; metric: 'done' | 'ms'; onTip: (tip: Tip | null) => void }) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 52 * 7, 12)
  const cells = Array.from({ length: 52 * 7 + now.getDay() + 1 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12))
  const steps = metric === 'done' ? [1, 20, 60, 120] : [1, 5 * 60e3, 15 * 60e3, 30 * 60e3]
  const lv = (v: number) => steps.filter(x => v >= x).length
  return <div className="mt-4 overflow-x-auto">
    <div className="grid w-max grid-flow-col grid-rows-[16px_repeat(7,13px)] gap-[3px]" data-testid="calendar">
      <span />{[t('Sun'), t('Mon'), t('Tue'), t('Wed'), t('Thu'), t('Fri'), t('Sat')].map((w, i) => <span key={w} className="pr-1 text-[10px] leading-[13px] text-muted">{i % 2 ? w : ''}</span>)}
      {cells.map((c, i) => {
        const k = dayKey(c), v = days[k], n = lv(v?.[metric] ?? 0)
        const first = i % 7 === 0 && c.getDate() <= 7
        return [i % 7 === 0 && <span key={'m' + k} className="w-[13px] overflow-visible text-[10px] whitespace-nowrap text-muted">{first ? t('Month {n}', { n: c.getMonth() + 1 }) : ''}</span>,
          <span key={k} className="h-[13px] w-[13px] rounded-[3px]" style={{ background: n ? `var(--s${n})` : 'var(--raised)' }} aria-label={t('{a}: {b}', { a: k, b: t('{n} tasks', { n: v?.done ?? 0 }) })}
            onPointerEnter={e => onTip({ ...at(e.currentTarget), title: k, lines: v ? [t('{n} tasks completed', { n: v.done }), t('Practiced {d}', { d: duration(v.ms) }), t('{p} accuracy', { p: pct(v.ok + v.err ? v.ok / (v.ok + v.err) : null) })] : [t('No practice')] })} onPointerLeave={() => onTip(null)} />]
      })}
    </div>
  </div>
}
