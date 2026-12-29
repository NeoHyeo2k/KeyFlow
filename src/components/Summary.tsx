import { t, type Msg } from '../lib/i18n'
import { useEffect, useRef } from 'react'
import { bindingOf, capsText } from '../lib/keys'
import { byId } from '../lib/shortcuts'
import { useData } from '../lib/store'
import type { Result } from './Practice'
import { Button, Combo, Page, duration, pct, sec } from './ui'

export function Summary({ title, result: r, note, actions }: { title: string; result: Result; note?: string; actions: { label: string; run: () => void }[] }) {
  const { settings } = useData()
  const first = useRef<HTMLDivElement>(null)
  // Focus a little later, so the last task's key press does not trigger the button
  useEffect(() => { const timer = setTimeout(() => first.current?.querySelector('button')?.focus(), 400); return () => clearTimeout(timer) }, [])
  const items = [[t('Completed'), t('{n} tasks', { n: r.done })], [t('Accuracy'), pct(r.accuracy)], [t('Avg. reaction'), sec(r.avgRt)], [t('Best streak'), String(r.bestStreak)], [t('Mistakes'), String(r.errors)], [t('Time'), duration(r.ms)]]
  return <Page title={title} desc={note}>
    <dl className="mt-8 grid grid-cols-3 gap-x-8 gap-y-6 sm:grid-cols-6" data-testid="summary">{items.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="text-2xl font-semibold whitespace-nowrap tabular-nums">{v}</dd></div>)}</dl>
    {(r.weak.length > 0 || r.mouse > 0) && <div className="mt-10">
      {r.weak.length > 0 && <><h2 className="text-base font-semibold">{t('Needs work')}</h2><ul className="mt-3 space-y-2">{r.weak.map(id => <li key={id} className="flex items-center gap-3">{byId[id].combo && <Combo combo={bindingOf(id, settings)} config={settings} />}<span>{t(byId[id].name)}</span><span className="text-muted">{byId[id].tip && capsText(t(byId[id].tip as Msg), settings)}</span></li>)}</ul></>}
      {r.mouse > 0 && <p className="mt-4 text-muted">{t('You clicked the editor {n} times this round.', { n: r.mouse })}</p>}
    </div>}
    <div ref={first} className="mt-10 flex flex-wrap gap-3">{actions.map((a, i) => <Button key={a.label} kind={i ? 'plain' : 'primary'} onClick={a.run}>{a.label}</Button>)}</div>
  </Page>
}
