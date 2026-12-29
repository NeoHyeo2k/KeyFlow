import { t } from '../lib/i18n'
import { Eye, EyeOff, LogOut, Menu, MousePointer2Off, RotateCcw, SkipForward } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Picker } from '../lib/adaptive'
import { Attempt } from '../lib/judge'
import { bindingOf, capsText, charCodes, codesOf, isAvailable } from '../lib/keys'
import { groupSteps, type Problem, type Step } from '../lib/problems'
import { mulberry32 } from '../lib/rng'
import { byId } from '../lib/shortcuts'
import type { State } from '../lib/sim'
import { flushActivity, getData, recordActivity, recordError, recordMouse, recordPass, useData } from '../lib/store'
import { CodeEditor, type EditorHandle } from './CodeEditor'
import { KeyLog, useKeyLog } from './KeyLog'
import { Keyboard } from './Keyboard'
import { TargetPanel } from './TargetPanel'
import { Button, Combo, Kbd, Rich, cx, pct, sec } from './ui'

export interface Result { done: number; errors: number; skipped: number; mouse: number; avgRt: number | null; accuracy: number; bestStreak: number; ms: number; weak: string[] }
interface Props {
  label: string
  levels: number[]
  mode: 'teach' | 'muscle' | 'timed'
  count?: number
  seconds?: number
  onExit: () => void
  onDone: (r: Result) => void
}
const zero = { done: 0, errors: 0, skipped: 0, mouse: 0, rt: 0, streak: 0, bestStreak: 0 }
const HINT_DELAY = 3000

export default function Practice({ label, levels, mode, count, seconds, onExit, onDone }: Props) {
  const data = useData(), cfg = data.settings
  const editor = useRef<EditorHandle>(null)
  const picker = useRef<Picker>(null)
  picker.current ??= new Picker(levels, mulberry32((Math.random() * 2 ** 32) >>> 0), mode === 'muscle' ? 2 : 1, mode === 'timed' ? 14 : Infinity)
  const attempt = useRef<Attempt>(null)
  const locked = useRef(false)
  const tally = useRef({ ...zero })
  const weak = useRef(new Map<string, number>())
  const ended = useRef(false)
  // The parent passes a new function on every render; keep it in a ref so that stats updates do not deal the tasks again
  const done = useRef(onDone)
  done.current = onDone

  const [problem, setProblem] = useState<Problem | null>(null)
  const [steps, setSteps] = useState<Step[]>([])
  const [score, setScore] = useState(zero)
  const [flash, setFlash] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string; n: number } | null>(null)
  const [paused, setPaused] = useState(false)
  const [focused, setFocused] = useState(true)
  const [idle, setIdle] = useState(false)
  const [forceHint, setForceHint] = useState<boolean | null>(null)
  const { entries, push } = useKeyLog(cfg)

  // ---------- Timing ----------
  const clock = useRef({ start: 0, elapsed: 0, running: false, sessionStart: performance.now(), pausedAt: 0, pausedMs: 0 })
  const [left, setLeft] = useState(seconds ?? 0)
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const nextTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const sync = () => setScore({ ...tally.current })
  const say = (kind: 'ok' | 'bad' | 'info', text: string) => setFlash(f => ({ kind, text, n: (f?.n ?? 0) + 1 }))
  const rearm = () => {
    setIdle(false)
    clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => setIdle(true), HINT_DELAY)
  }

  const finish = useCallback(() => {
    if (ended.current) return
    ended.current = true
    flushActivity()
    const n = tally.current, c = clock.current
    done.current({
      done: n.done, errors: n.errors, skipped: n.skipped, mouse: n.mouse, avgRt: n.done ? n.rt / n.done : null, bestStreak: n.bestStreak,
      accuracy: n.done + n.errors ? n.done / (n.done + n.errors) : 0, ms: performance.now() - c.sessionStart - c.pausedMs,
      weak: [...weak.current].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]),
    })
  }, [])

  const showGoal = (p: Problem, s: State) => editor.current?.target(p.check !== 'text' && s.text === p.goal.text ? p.goal : null)

  const begin = useCallback((p: Problem) => {
    const a = new Attempt(p, getData().settings, performance.now())
    attempt.current = a
    locked.current = false
    editor.current!.load(p.start, p.base)
    showGoal(p, p.start)
    setProblem(p)
    setSteps(a.next())
    rearm()
  }, [])
  const advance = useCallback(() => {
    if (count && tally.current.done + tally.current.skipped >= count) return finish()
    const p = picker.current!.next(getData().settings, getData().keys)
    if (p) begin(p)
  }, [begin, count, finish])

  useEffect(() => {
    advance()
    editor.current?.focus()
    return () => { clearTimeout(idleTimer.current); clearTimeout(nextTimer.current); flushActivity() }
  }, [advance])

  useEffect(() => {
    if (!seconds) return
    const timer = setInterval(() => {
      const c = clock.current
      const ms = c.elapsed + (c.running ? performance.now() - c.start : 0)
      setLeft(Math.max(0, seconds - ms / 1000))
      if (ms >= seconds * 1000) { clearInterval(timer); locked.current = true; clearTimeout(nextTimer.current); finish() }
    }, 100)
    return () => clearInterval(timer)
  }, [seconds, finish])

  const active = () => {
    recordActivity()
    rearm()
    const c = clock.current
    if (seconds && !c.running) { c.running = true; c.start = performance.now() }
  }
  const mistake = (text: string, key: string | null) => {
    tally.current.errors++; tally.current.streak = 0
    recordError(key)
    if (key) {
      weak.current.set(key, (weak.current.get(key) ?? 0) + 1)
      // Level 7 deals tasks by type and is not reordered by shortcut
      const p = attempt.current!.problem
      if (mode === 'muscle' && p.level !== 7) picker.current!.requeue(p.level, p.focus)
    }
    say('bad', text)
    sync()
  }

  // ---------- Editor events ----------
  const onShortcut = (id: string, repeat: boolean) => {
    push({ combo: byId[id].combo && id !== 'tabout' ? bindingOf(id, cfg) : 'Tab', name: t(byId[id].name), repeat })
    if (locked.current || !attempt.current) return false
    active()
    const blame = attempt.current.blame()
    const v = attempt.current.onShortcut(id, performance.now(), repeat)
    if (v.error && !repeat) mistake(v.error, blame)
    return v.allow
  }
  const onType = (ch: string, repeat: boolean) => {
    push({ text: ch, name: t('Typed text'), repeat })
    if (locked.current || !attempt.current) return false
    active()
    const blame = attempt.current.blame()
    const v = attempt.current.onType(ch, performance.now())
    if (v.error && !repeat) mistake(v.error, blame)
    return v.allow
  }
  const onUnknown = (combo: string) => {
    push({ combo, name: t('Not a shortcut in this profile'), repeat: false })
    if (locked.current || !attempt.current) return
    active()
    const blame = attempt.current.blame()
    mistake(attempt.current.onUnknown(combo, performance.now()).error!, blame)
  }
  const onChange = (s: State) => {
    const a = attempt.current
    if (!a || locked.current) return
    const blame = a.blame()
    const r = a.onState(s)
    if (r.error) mistake(r.error, blame)
    showGoal(a.problem, s)
    setSteps(a.next())
    if (!r.pass) return
    locked.current = true
    clearTimeout(idleTimer.current)
    const n = tally.current
    n.done++; n.streak++; n.bestStreak = Math.max(n.bestStreak, n.streak)
    n.rt += (a.firstKeyAt ?? a.startedAt) - a.startedAt
    recordPass(a.used, id => byId[id].level > 0, n.streak)
    say('ok', t('Correct'))
    sync()
    nextTimer.current = setTimeout(advance, mode === 'timed' ? 160 : 380)
  }
  const onMouse = () => {
    recordMouse()
    tally.current.mouse++
    if (cfg.noMouse) mistake(t('No-mouse challenge: clicking the editor counts as a violation'), null)
    else { say('info', t('Only the keyboard moves the cursor here. This click was added to your mouse count.')); sync() }
  }

  // ---------- Menu actions ----------
  const pause = () => {
    if (ended.current) return
    const c = clock.current
    if (c.running) { c.elapsed += performance.now() - c.start; c.running = false }
    c.pausedAt = performance.now()
    clearTimeout(idleTimer.current)
    setPaused(true)
  }
  const resume = () => {
    const c = clock.current, gap = performance.now() - c.pausedAt
    c.pausedMs += gap
    attempt.current?.shift(gap)
    if (seconds && c.elapsed) { c.start = performance.now(); c.running = true }
    setPaused(false)
    rearm()
    editor.current?.focus()
  }
  const busy = () => locked.current && !!attempt.current && problem === attempt.current.problem
  const restart = () => { if (busy() || !attempt.current) return; begin(attempt.current.problem); editor.current?.focus() }
  const skip = () => {
    if (busy() || !attempt.current) return
    tally.current.skipped++
    mistake(t('Skipped. This counts as one mistake.'), attempt.current.blame())
    advance()
    editor.current?.focus()
  }
  const hintOn = mode !== 'timed' && (forceHint ?? (mode === 'teach' || idle))
  const toggleHint = () => { setForceHint(!hintOn); editor.current?.focus() }
  const act = (f: () => void) => () => { if (paused) resume(); f() }

  const none = !problem && !isAvailableAny(levels, cfg.profile)
  const step = steps[0]
  const hintCodes = hintOn && step ? ('ch' in step ? charCodes(step.ch) : codesOf(bindingOf(step.sc, cfg), cfg.modMap)) : undefined
  const guide = step && !('ch' in step) ? byId[step.sc] : byId[problem?.focus ?? '']
  const panel = levels.some(l => [3, 5, 6, 7].includes(l))
  const passed = flash?.kind === 'ok' && locked.current
  const accuracy = score.done + score.errors ? score.done / (score.done + score.errors) : null

  return <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-3 px-6 py-4">
    <div className="flex items-center gap-4">
      <h1 className="shrink-0 font-semibold">{label}</h1>
      {cfg.noMouse && <span className="flex items-center gap-1.5 text-xs text-accent"><MousePointer2Off size={14} />{t('No mouse')}</span>}
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label={t('Progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(seconds ? (left / seconds) * 100 : ((score.done + score.skipped) / count!) * 100)}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${seconds ? (left / seconds) * 100 : ((score.done + score.skipped) / count!) * 100}%` }} />
      </div>
      <span className="w-20 text-right tabular-nums" data-testid="progress">{seconds ? t('{n} s', { n: left.toFixed(1) }) : `${Math.min(count!, score.done + score.skipped + 1)} / ${count}`}</span>
      <div className="flex gap-1">
        {mode !== 'timed' && <Button kind="quiet" className="px-2!" aria-label={hintOn ? t('Hide hints') : t('Show hints')} title={hintOn ? t('Hide hints') : t('Show hints')} onClick={toggleHint}>{hintOn ? <Eye size={16} /> : <EyeOff size={16} />}</Button>}
        <Button kind="quiet" className="px-2!" aria-label={t('Restart this task')} title={t('Restart this task')} onClick={restart}><RotateCcw size={16} /></Button>
        <Button kind="quiet" className="px-2!" aria-label={t('Skip this task')} title={t('Skip this task')} onClick={skip}><SkipForward size={16} /></Button>
        <Button kind="quiet" className="px-2.5!" onClick={pause}><Menu size={16} />{t('Menu')}<Kbd small>Esc</Kbd></Button>
      </div>
    </div>

    <section aria-live="polite" className="min-h-14">
      {problem && <div key={problem.key} className="rise">
        <p className="text-lg font-medium" data-testid="task"><Rich text={problem.title()} /></p>
        <p className="text-xs text-muted">{problem.topic && problem.topic() + ' · '}{problem.kind === 'directed' ? t('Use the required keys') : t('Any keyboard method works')}{problem.altTexts.length > 0 && t(' · Equivalent code is accepted')}{seconds && !clock.current.running ? t(' · The timer starts on your first key') : ''}</p>
      </div>}
      {none && <p>{t('The current shortcut profile does not support this level.')}</p>}
    </section>

    <div className="relative grid max-h-[440px] min-h-[200px] flex-1 basis-0 grid-rows-[minmax(0,1fr)] gap-3" style={{ gridTemplateColumns: panel ? 'minmax(0,3fr) minmax(0,2fr)' : '1fr' }}>
      <div className={cx('relative overflow-hidden rounded-xl border-2 transition-colors duration-150', passed ? 'border-accent' : flash?.kind === 'bad' ? 'border-bad' : 'border-line')} data-testid="frame">
        <div className="h-full" ref={useShake(flash)}>
          <CodeEditor ref={editor} config={cfg} theme={cfg.theme} fontSize={cfg.fontSize} onShortcut={(s, r) => onShortcut(s.id, r)} onType={onType} onUnknown={onUnknown}
            onChange={onChange} onEscape={pause} onMouse={onMouse} onFocus={setFocused}
            onIme={() => say('info', t('An input method editor is active. Switch to English input to continue.'))} />
        </div>
        {!focused && !paused && <button type="button" onClick={() => editor.current?.focus()} className="absolute inset-0 flex items-center justify-center bg-bg/70 backdrop-blur-[2px]">{t('Click or press Enter to return to the editor')}</button>}
      </div>
      {panel && problem && <TargetPanel problem={problem} fontSize={cfg.fontSize} theme={cfg.theme} />}
      {paused && <PauseMenu timed={mode === 'timed'} hintOn={hintOn} onResume={resume} onRestart={act(restart)} onSkip={act(skip)} onHint={act(toggleHint)} onExit={() => { flushActivity(); onExit() }} />}
    </div>

    <div className="flex min-h-12 items-start justify-between gap-6">
      <div className="min-w-0 flex-1" data-testid="hint">
        {flash && flash.kind !== 'ok' ? <p key={flash.n} className={cx('rise', flash.kind === 'bad' ? 'text-bad' : 'text-muted')} role="status">{flash.text}</p> : null}
        {hintOn && problem && !passed && <div className={cx(mode === 'muscle' && forceHint === null && 'hint-fade')}>
          {steps.length ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {groupSteps(steps, cfg).slice(0, 6).map((g, i) => <span key={i} className={cx('inline-flex items-center gap-1.5', i > 0 && 'opacity-55')}>
              {g.combo ? <Combo combo={g.combo} config={cfg} /> : <>{t('Type ')}<code>{g.text}</code></>}{g.n > 1 && <span className="text-muted">× {g.n}</span>}</span>)}
            {guide && <span className="text-xs text-muted">{t(guide.name)}{guide.tip && <> · {capsText(t(guide.tip), cfg)}</>}</span>}
          </div> : <p className="flex flex-wrap items-center gap-2 text-muted">{t('You left the suggested path. Finish it your own way, or go back with')} {isAvailable('undo', cfg) && <Combo combo={bindingOf('undo', cfg)} config={cfg} small />} {t('(undo).')}</p>}
        </div>}
      </div>
      <KeyLog entries={entries} config={cfg} />
    </div>

    <div className="flex items-end gap-8">
      {cfg.showKeyboard && <div className="min-w-0 flex-1"><Keyboard config={cfg} size={cfg.kbSize} hint={hintCodes} /></div>}
      <dl className={cx('flex shrink-0 gap-x-8 gap-y-3', cfg.showKeyboard ? 'w-28 flex-col' : 'w-full justify-center')}>
        {[[t('Accuracy'), pct(accuracy)], [t('Avg. reaction'), sec(score.done ? score.rt / score.done : null)], [t('Streak'), String(score.streak)], ...(seconds ? [[t('Tasks completed'), String(score.done)]] : [])]
          .map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
    </div>
  </main>
}

const isAvailableAny = (levels: number[], profile: string) => !(profile === 'macos' && levels.every(l => l === 5))

/** Shake slightly on a mistake, without remounting the editor */
function useShake(flash: { kind: string; n: number } | null) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (flash?.kind !== 'bad' || !el.current) return
    const n = el.current
    n.classList.remove('shake'); void n.offsetWidth; n.classList.add('shake')
  }, [flash])
  return el
}

function PauseMenu({ timed, hintOn, onResume, onRestart, onSkip, onHint, onExit }: { timed: boolean; hintOn: boolean; onResume: () => void; onRestart: () => void; onSkip: () => void; onHint: () => void; onExit: () => void }) {
  const items = [
    { key: 'Esc', label: t('Resume'), icon: null, run: onResume }, { key: 'R', label: t('Restart this task'), icon: RotateCcw, run: onRestart }, { key: 'S', label: t('Skip this task'), icon: SkipForward, run: onSkip },
    ...(timed ? [] : [{ key: 'H', label: hintOn ? t('Hide hints') : t('Show hints'), icon: hintOn ? EyeOff : Eye, run: onHint }]), { key: 'Q', label: t('Quit practice'), icon: LogOut, run: onExit },
  ]
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.querySelector('button')?.focus() }, [])
  return <div ref={box} role="dialog" aria-modal="true" aria-label={t('Practice menu')} className="rise absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-bg/85 backdrop-blur-md"
    onKeyDown={e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const bs = [...box.current!.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement)
      const hit = items.find(x => x.key === (e.key === 'Escape' ? 'Esc' : e.key.toUpperCase()))
      const d = e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || e.key === 'Tab' ? -1 : 0
      if (!hit && !d) return
      e.preventDefault(); e.stopPropagation()
      if (hit) hit.run()
      else bs[(i + d + bs.length) % bs.length].focus()
    }}>
    <div className="flex w-72 flex-col">
      {items.map(x => <button key={x.key} type="button" onClick={x.run} className="flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-raised focus:bg-raised">
        <span className="w-4">{x.icon && <x.icon size={16} />}</span><span className="flex-1">{x.label}</span><Kbd small>{x.key}</Kbd></button>)}
    </div>
  </div>
}
