import { t } from '../lib/i18n'
import { Suspense, lazy, useState } from 'react'
import type { Result } from '../components/Practice'
import { Summary } from '../components/Summary'
import { Button, Page, Segmented, Toggle, cx, pct, sec } from '../components/ui'
import { LEVELS, focusesOf } from '../lib/problems'
import { dayKey, setSettings, update, useData } from '../lib/store'

const Practice = lazy(() => import('../components/Practice'))
const SECS = [30, 60, 120] as const

export function Timed() {
  const { settings: s, timed } = useData()
  const [run, setRun] = useState<number | null>(null)
  const [result, setResult] = useState<{ r: Result; record: boolean } | null>(null)
  const levels = s.timedLevels.filter(n => focusesOf(n, s).length)
  const start = () => { setResult(null); setRun(Date.now()) }

  if (run && result) return <Summary title={t('{n} s challenge', { n: s.timedSecs })} result={result.r} note={result.record ? t('New personal best!') : timed[s.timedSecs] ? t('Personal best: {n} tasks, {p} accuracy', { n: timed[s.timedSecs].done, p: pct(timed[s.timedSecs].accuracy) }) : undefined}
    actions={[{ label: t('Try again'), run: start }, { label: t('Change settings'), run: () => { setRun(null); setResult(null) } }]} />
  if (run) return <Suspense fallback={<p className="p-10 text-center text-muted">{t('Loading editor…')}</p>}>
    <Practice key={run} label={t('{n} s challenge', { n: s.timedSecs })} levels={levels} mode="timed" seconds={s.timedSecs} onExit={() => setRun(null)}
      onDone={r => {
        const old = timed[s.timedSecs], record = r.done > 0 && (!old || r.done > old.done || (r.done === old.done && r.accuracy > old.accuracy))
        if (record) update(d => ({ timed: { ...d.timed, [s.timedSecs]: { done: r.done, accuracy: r.accuracy, avgRt: r.avgRt ?? 0, date: dayKey() } } }))
        setResult({ r, record })
      }} /></Suspense>

  return <Page title={t('Timed')} desc={t('Finish as many tasks as you can, without hints. The timer starts on your first key.')}>
    <div className="mt-8 grid max-w-3xl grid-cols-[6rem_1fr] items-center gap-x-6 gap-y-6">
      <span className="text-muted">{t('Duration')}</span>
      <Segmented label={t('Duration')} value={s.timedSecs} onChange={timedSecs => setSettings({ timedSecs })} options={SECS.map(v => ({ value: v, label: t('{n} s', { n: v }) }))} />
      <span className="self-start pt-1.5 text-muted">{t('Challenge levels')}</span>
      <div className="flex flex-wrap gap-2">{LEVELS.slice(0, 6).map(l => {
        const on = s.timedLevels.includes(l.n), ok = focusesOf(l.n, s).length > 0
        return <button key={l.n} type="button" disabled={!ok} aria-pressed={on} title={ok ? undefined : t('Not supported by this profile')} onClick={() => setSettings({ timedLevels: on ? s.timedLevels.filter(x => x !== l.n) : [...s.timedLevels, l.n].sort() })}
          className={cx('rounded-lg border px-3 py-1.5', on ? 'border-accent bg-accent-soft text-ink' : 'border-line text-muted hover:text-ink')}>{l.n} {t(l.name)}</button>
      })}</div>
      <span className="self-start text-muted">{t('Modifiers')}</span>
      <div className="flex flex-wrap gap-8"><Toggle on={s.noMouse} onChange={noMouse => setSettings({ noMouse })} label={t('No-mouse challenge')} /><Toggle on={s.disableArrows} onChange={disableArrows => setSettings({ disableArrows })} label={t('Disable arrow keys')} /></div>
    </div>
    <div className="mt-8 flex items-center gap-4"><Button kind="primary" autoFocus disabled={!levels.length} onClick={start}>{t('Start')}</Button>{!levels.length && <span className="text-muted">{t('Choose at least one available level')}</span>}</div>
    <h2 className="mt-12 text-base font-semibold">{t('Personal bests')}</h2>
    <Bests timed={timed} />
  </Page>
}

export function Bests({ timed }: { timed: ReturnType<typeof useData>['timed'] }) {
  return <table className="mt-3 w-full max-w-3xl text-left tabular-nums"><thead className="text-xs text-muted"><tr>{[t('Duration'), t('Completed'), t('Accuracy'), t('Avg. reaction'), t('Date')].map(h => <th key={h} className="border-b border-line py-2 font-normal">{h}</th>)}</tr></thead>
    <tbody>{SECS.map(v => { const b = timed[v]; return <tr key={v} className="border-b border-line"><td className="py-2.5">{t('{n} s', { n: v })}</td>{b ? <><td>{t('{n} tasks', { n: b.done })}</td><td>{pct(b.accuracy)}</td><td>{sec(b.avgRt)}</td><td>{b.date}</td></> : <td colSpan={4} className="text-muted">{t('No record yet')}</td>}</tr> })}</tbody></table>
}
