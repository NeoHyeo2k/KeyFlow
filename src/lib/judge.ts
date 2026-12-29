import { t } from './i18n'
import { bindingOf, capsOf, capsText, isAvailable, type KeyConfig } from './keys'
import { shortestPath, usesPair, type Problem, type Step } from './problems'
import { byId, PLAIN_ARROWS } from './shortcuts'
import { lineOf, lineStart, sameState, type State } from './sim'

const trimLines = (t: string) => t.split('\n').map(l => l.trimEnd()).join('\n')
const spans = (s: State) => s.sels.map(x => [Math.min(x.a, x.h), Math.max(x.a, x.h)].map(o => `${lineOf(s.text, o)}:${o - lineStart(s.text, o)}`).join('-')).sort().join()

/** Looks only at the result: is the text right, and do the cursor / selection positions match exactly */
export function matches(p: Problem, s: State) {
  const text = p.check === 'cursor' ? s.text === p.goal.text : [p.goal.text, ...p.altTexts].some(t => trimLines(t) === trimLines(s.text))
  return text && (p.check === 'text' || spans(s) === spans(p.goal))
}

export interface Verdict { allow: boolean; error?: string }
const OK: Verdict = { allow: true }

/** Judges a single task. Independent of the UI, and time is passed in, which keeps it testable */
export class Attempt {
  errors = 0
  /** Shortcuts actually used in this task → reaction time in ms */
  used = new Map<string, number>()
  firstKeyAt: number | null = null
  readonly required: Set<string>
  readonly typing: boolean
  private lastAt: number
  private strayed = false
  private inverse: Set<string>
  state: State

  constructor(readonly problem: Problem, private c: KeyConfig, public startedAt: number) {
    this.lastAt = startedAt
    this.state = problem.start
    this.typing = problem.steps.some(s => 'ch' in s)
    this.required = new Set(problem.steps.flatMap((s, i) => {
      const id = 'sc' in s ? s.sc : usesPair(s.ch, problem.states[i])
      return id ? [id] : []
    }))
    this.inverse = new Set([...this.required].flatMap(i => byId[i].inverse ?? []))
  }

  /** Resumes timing after a pause; paused time does not count as reaction time */
  shift(ms: number) { this.lastAt += ms; this.startedAt += ms }

  private touch(now: number) { this.firstKeyAt ??= now; const d = now - this.lastAt; this.lastAt = now; return d }
  private fail(error: string): Verdict { this.errors++; return { allow: false, error } }
  private name(id: string) { const b = bindingOf(id, this.c); return b ? capsOf(b, this.c).join(' + ') : t(byId[id].name) }
  private expected() {
    const n = this.next()[0] ?? this.problem.steps[0]
    if ('ch' in n) return t('typing {ch}', { ch: n.ch === ' ' ? t('space') : n.ch })
    const s = byId[n.sc]
    return t('{key} ({tip})', { key: this.name(n.sc), tip: capsText(t(s.tip || s.name), this.c) })
  }
  /** Which shortcut a mistake is attributed to */
  blame() {
    const n = this.next()[0]
    return n && 'sc' in n && byId[n.sc].level > 0 ? n.sc : this.problem.focus
  }

  onShortcut(id: string, now: number, repeat = false): Verdict {
    const d = this.touch(now)
    if (this.c.disableArrows && PLAIN_ARROWS.has(id)) return this.fail(capsText(t('Arrow keys are disabled. Use Ctrl + F / B / P / N instead.'), this.c))
    if (this.problem.kind === 'directed') {
      const fix = id === 'undo' || (this.typing && (id === 'backspace' || id === 'ctrl-h'))
      if (!this.required.has(id) && !fix) {
        if (repeat) return { allow: false }
        const msg = t('You pressed {key} ({name}). This task needs {want}', { key: this.name(id), name: t(byId[id].name), want: this.expected() })
        // Overshooting may be corrected in the other direction, but counts as one mistake
        if (this.inverse.has(id)) { this.errors++; return { allow: true, error: t('Went too far? {msg}', { msg }) } }
        return this.fail(msg)
      }
    }
    if (!repeat && !this.used.has(id)) this.used.set(id, d)
    return OK
  }

  onType(ch: string, now: number): Verdict {
    const d = this.touch(now)
    if (this.problem.kind === 'directed' && !this.typing) return this.fail(t('This task needs no typing. Press {want}', { want: this.expected() }))
    const id = usesPair(ch, this.state)
    if (id && !this.used.has(id)) this.used.set(id, d)
    return OK
  }

  onUnknown(combo: string, now: number): Verdict {
    this.touch(now)
    return this.fail(t('{key} is not a shortcut in this profile.', { key: capsOf(combo, this.c).join(' + ') }))
  }

  /** Called after the editor state changes */
  onState(s: State): { pass: boolean; error?: string } {
    this.state = s
    if (matches(this.problem, s) && (this.problem.kind === 'free' || [...this.required].every(i => this.used.has(i)))) return { pass: true }
    if (this.problem.kind === 'directed' && this.typing) {
      const off = !this.problem.states.some(x => sameState(x, s))
      if (off && !this.strayed) { this.strayed = true; this.errors++; return { pass: false, error: t('Your input does not match the target. Fix it with Backspace or undo.') } }
      if (!off) this.strayed = false
    }
    return { pass: false }
  }

  /** Steps still needed from the current state; empty when off the reference path */
  next(): Step[] {
    const { states, steps, check, goal } = this.problem
    for (let i = states.length - 1; i >= 0; i--) if (sameState(states[i], this.state)) return steps.slice(i)
    if (check === 'cursor' && goal.sels.length === 1 && goal.sels[0].a === goal.sels[0].h && this.state.text === goal.text) {
      const path = shortestPath(this.state, goal.sels[0].h, this.c)
      const ok = path && (this.problem.kind === 'free' ? path : path.every(i => this.required.has(i) || this.inverse.has(i)) ? path : null)
      if (ok) return ok.map(sc => ({ sc }))
      const inv = [...this.inverse].find(i => isAvailable(i, this.c))
      if (inv) return [{ sc: inv }]
    }
    return []
  }
}
