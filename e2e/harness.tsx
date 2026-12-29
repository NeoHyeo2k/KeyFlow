// For e2e only: loads any task with the real editor component and judging logic; not part of the production build
import { createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { CodeEditor, type EditorHandle } from '../src/components/CodeEditor'
import { Attempt } from '../src/lib/judge'
import { IDENTITY, bindingOf, type KeyConfig } from '../src/lib/keys'
import { LEVELS, focusesOf, generate, type Problem } from '../src/lib/problems'
import { mulberry32 } from '../src/lib/rng'
import type { ProfileId } from '../src/lib/shortcuts'
import { sameState, type State } from '../src/lib/sim'

const ref = createRef<EditorHandle>()
let c: KeyConfig
let problems: Problem[] = []
let attempt: Attempt | null = null
let pass = false
let log: string[] = []
const root = createRoot(document.getElementById('root')!)
const render = () => root.render(<CodeEditor ref={ref} config={c} theme="dark" fontSize={16}
  onShortcut={(s, rep) => { log.push(s.id); return attempt ? attempt.onShortcut(s.id, performance.now(), rep).allow : true }}
  onType={ch => (attempt ? attempt.onType(ch, performance.now()).allow : true)}
  onUnknown={x => log.push('?' + x)} onMouse={() => log.push('mouse')}
  onChange={s => { if (attempt?.onState(s).pass) pass = true }} />)

const api = {
  setup(profile: ProfileId, perFocus: number, seed: number) {
    c = { profile, custom: {}, modMap: IDENTITY, tabOut: true, disableArrows: false, caps: 'mac', swapped: false }
    problems = []
    const r = mulberry32(seed)
    for (const { n } of LEVELS) for (const f of focusesOf(n, c)) {
      for (let i = 0, k = 0; i < 400 && k < (n === 7 ? perFocus * 3 : perFocus); i++) { const p = generate(n, f, r, c); if (p) { problems.push(p); k++ } }
    }
    render()
    return problems.map(p => ({ level: p.level, focus: p.focus, title: p.title(), steps: p.steps.map(s => ('ch' in s ? s : { combo: bindingOf(s.sc, c) })) }))
  },
  load(i: number) { pass = false; attempt = new Attempt(problems[i], c, performance.now()); ref.current!.load(problems[i].start, problems[i].base); ref.current!.focus() },
  /** Compares with the simulator state after step k */
  check(i: number, k: number) {
    const real = ref.current!.state(), sim = problems[i].states[k]
    return { same: sameState(real, sim), pass, errors: attempt!.errors, real, sim }
  },
  raw(s: State, cfg: Partial<KeyConfig> = {}) { c = { ...c, ...cfg }; render(); attempt = null; log = []; ref.current!.load(s); ref.current!.focus() },
  state: () => ref.current!.state(), log: () => log,
}
export type Harness = typeof api
Object.assign(window, { harness: api })
