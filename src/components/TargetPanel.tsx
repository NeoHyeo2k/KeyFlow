import { t } from '../lib/i18n'
import { useEffect, useMemo, useState } from 'react'
import { monaco } from '../lib/monaco'
import type { Problem } from '../lib/problems'
import { lineOf, lineStart } from '../lib/sim'
import { cx } from './ui'

/** Target state: highlights changed lines and marks the target cursor or selection */
export function TargetPanel({ problem, fontSize, theme }: { problem: Problem; fontSize: number; theme: string }) {
  const { goal, start, check } = problem
  const [html, setHtml] = useState<{ text: string; lines: string[] } | null>(null)
  useEffect(() => {
    let live = true
    void monaco.editor.colorize(goal.text, 'python', {}).then(h => { if (live) setHtml({ text: goal.text, lines: h.split('<br/>') }) })
    return () => { live = false }
  }, [goal.text, theme])
  const lines = goal.text.split('\n')
  const changed = useMemo(() => {
    const a = start.text.split('\n')
    let p = 0, s = 0
    while (p < Math.min(a.length, lines.length) && a[p] === lines[p]) p++
    while (s < Math.min(a.length, lines.length) - p && a[a.length - 1 - s] === lines[lines.length - 1 - s]) s++
    return (i: number) => i >= p && i < lines.length - s
  }, [problem])
  const size = fontSize - 3
  return <div className="relative overflow-auto rounded-xl bg-surface py-3.5" data-testid="target" style={{ fontSize: size, lineHeight: 1.65 }}>
    <div className="px-4 pb-1.5 font-sans text-xs text-muted">{t('Target')}</div>
    <div className="w-max min-w-full font-mono">
      {lines.map((l, i) => {
        const marks = check === 'text' ? [] : goal.sels.flatMap(s => {
          const lo = Math.min(s.a, s.h), hi = Math.max(s.a, s.h), a = lineOf(goal.text, lo), b = lineOf(goal.text, hi)
          if (i < a || i > b) return []
          const c0 = i === a ? lo - lineStart(goal.text, lo) : 0, c1 = i === b ? hi - lineStart(goal.text, hi) : l.length
          return [{ c0, w: c1 - c0, caret: lo === hi }]
        })
        return <div key={i} className={cx('relative h-[1.65em] whitespace-pre px-4', changed(i) && 'bg-accent-soft')}>
          {marks.map((m, k) => <span key={k} className={cx('absolute top-0 h-full', m.caret ? 'goal-caret' : 'goal-sel')} style={{ left: `calc(1rem + ${m.c0}ch)`, width: m.caret ? '1ch' : `${m.w}ch` }} />)}
          {html?.text === goal.text && html.lines[i] !== undefined ? <span className="relative" dangerouslySetInnerHTML={{ __html: html.lines[i] }} /> : <span className="relative">{l}</span>}
        </div>
      })}
    </div>
  </div>
}
