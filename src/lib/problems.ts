import { L, t as tr, type Msg, type Text } from './i18n'
import { bindingOf, commandOf, isAvailable, type KeyConfig } from './keys'
import { int, pick, type Rng } from './rng'
import { TRAINABLE } from './shortcuts'
import { caret, exec, isCloser, lineEnd, lineOf, lineStart, matchBracket, occurrences, offsetAt, parse, sameState, typeChar, type State } from './sim'
import { TOPICS } from './snippets'

export type Step = { sc: string } | { ch: string }
export interface Problem {
  key: string
  level: number
  /** directed: the given shortcuts must be used; free: any keyboard operation */
  kind: 'directed' | 'free'
  focus: string
  topic?: Text
  title: Text
  start: State
  /** Undo tasks: load base, then edit it into start, leaving an undo entry */
  base?: State
  steps: Step[]
  states: State[]
  goal: State
  altTexts: string[]
  check: 'cursor' | 'text' | 'both'
}

export const LEVELS: { n: number; name: Msg; desc: Msg }[] = [
  { n: 1, name: 'Basic movement', desc: 'Letter keys instead of arrows' },
  { n: 2, name: 'Fast movement', desc: 'Jump by word, line or file' },
  { n: 3, name: 'Fast deletion', desc: 'Delete characters, words or lines' },
  { n: 4, name: 'Selection', desc: 'Precise selection and multiple cursors' },
  { n: 5, name: 'Code editing', desc: 'Insert, move, copy, comment, indent' },
  { n: 6, name: 'Brackets and quotes', desc: 'Auto-close, jump out, jump back' },
  { n: 7, name: 'LeetCode practice', desc: 'Use it all in real solutions' },
]

type Raw = Pick<Problem, 'title' | 'start'> & Partial<Pick<Problem, 'kind' | 'topic' | 'altTexts' | 'check' | 'base'>> & { steps: (string | { type: string })[] }

const type = (t: string) => ({ type: t })
const times = (id: string, n: number) => Array<string>(n).fill(id)

export function usesPair(ch: string, before: State): string | null {
  const s = before.sels[0]
  if (s.a !== s.h) return '([{"\''.includes(ch) ? 'pair-open' : null
  if (isCloser(ch) && before.text[s.h] === ch) return 'pair-close'
  return '([{"\''.includes(ch) ? 'pair-open' : null
}

/** Walks the reference path in the simulator to get the target state. Returns null when the current profile lacks a required key */
export function build(level: number, focus: string, raw: Raw, c: KeyConfig): Problem | null {
  const steps = raw.steps.flatMap((x): Step[] => typeof x === 'string' ? [{ sc: x }] : [...x.type].map(ch => ({ ch })))
  if (steps.some(x => 'sc' in x && !isAvailable(x.sc, c))) return null
  const states = [raw.start]
  for (const x of steps) {
    const cur = states[states.length - 1]
    states.push('ch' in x ? typeChar(cur, x.ch) : x.sc === 'undo' ? raw.base! : exec(cur, commandOf(x.sc, c)))
  }
  const goal = states[states.length - 1]
  const check = raw.check ?? (goal.text === raw.start.text ? 'cursor' : 'text')
  if (check === 'text' ? goal.text === raw.start.text : sameState(goal, raw.start)) return null
  // Every step must change something, otherwise the task contains a redundant key
  for (let i = 1; i < states.length; i++) if (sameState(states[i], states[i - 1])) return null
  return {
    level, focus, kind: raw.kind ?? 'directed', topic: raw.topic, title: raw.title, start: raw.start, base: raw.base,
    steps, states, goal, altTexts: raw.altTexts ?? [], check,
    key: [level, focus, raw.start.text, JSON.stringify(raw.start.sels), JSON.stringify(raw.steps)].join('§'),
  }
}

// ---------- Random material ----------
function snippet(r: Rng, min = 3, max = 6) {
  const ls = pick(r, TOPICS).code.split('\n')
  const n = Math.min(ls.length, int(r, min, max))
  const at = int(r, 0, ls.length - n)
  return ls.slice(at, at + n).join('\n')
}
const lines = (t: string) => t.split('\n')
const indentOf = (l: string) => /^\s*/.exec(l)![0].length
/** A column within a random line, outside the leading whitespace */
const codeCol = (r: Rng, l: string) => int(r, indentOf(l), l.length)
const at = (t: string, l: number, c: number) => caret(t, offsetAt(t, l, c))
const randLine = (r: Rng, t: string) => int(r, 0, lines(t).length - 1)
const code = (s: string) => '`' + s.trim() + '`'

type Gen = (r: Rng, c: KeyConfig) => Raw | null
const G: Record<string, Gen> = {
  // ----- Level 1 -----
  'ctrl-f': r => { const t = snippet(r), l = randLine(r, t), len = lines(t)[l].length, n = int(r, 1, 4), ind = indentOf(lines(t)[l])
    return len - ind < n ? null : { title: L('Move right {n} characters', { n }), start: at(t, l, int(r, ind, len - n)), steps: times('ctrl-f', n) } },
  'ctrl-b': r => { const t = snippet(r), l = randLine(r, t), len = lines(t)[l].length, n = int(r, 1, 4), ind = indentOf(lines(t)[l])
    return len - ind < n ? null : { title: L('Move left {n} characters', { n }), start: at(t, l, int(r, ind + n, len)), steps: times('ctrl-b', n) } },
  'ctrl-p': r => { const t = snippet(r, 4), n = int(r, 1, 3), l = int(r, n, lines(t).length - 1)
    if (r() < 0.25) return { title: L('Move up {n} lines, then to the line end', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: [...times('ctrl-p', n), 'ctrl-e'] }
    return { title: L('Move up {n} lines', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('ctrl-p', n) } },
  'ctrl-n': r => { const t = snippet(r, 4), n = int(r, 1, 3), l = int(r, 0, lines(t).length - 1 - n)
    if (r() < 0.25) return { title: L('Move down {n} lines, then to the line end', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: [...times('ctrl-n', n), 'ctrl-e'] }
    return { title: L('Move down {n} lines', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('ctrl-n', n) } },
  'ctrl-a': r => { const t = snippet(r), l = randLine(r, t); return { title: L('Move to the line start (column 1)'), start: at(t, l, codeCol(r, lines(t)[l])), steps: ['ctrl-a'] } },
  'ctrl-e': r => { const t = snippet(r), l = randLine(r, t); return { title: L('Move to line end'), start: at(t, l, codeCol(r, lines(t)[l])), steps: ['ctrl-e'] } },
  // ----- Level 2 -----
  'opt-left': r => {
    if (r() < 0.06) return { title: L('Jump to the start of the current word'), start: parse('if nums[mid] < tar|get:'), steps: ['opt-left'] }
    const t = snippet(r), l = randLine(r, t), n = int(r, 1, 3); return { title: L('Jump left {n} words', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('opt-left', n) } },
  'opt-right': r => { const t = snippet(r), l = randLine(r, t), n = int(r, 1, 3); return { title: L('Jump right {n} words, stopping at the word end', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('opt-right', n) } },
  'cmd-left': (r, c) => { const t = snippet(r), l = randLine(r, t); return { title: L(c.profile === 'macos' ? 'Move to line start' : 'Move to the first non-blank character of the line'), start: at(t, l, int(r, indentOf(lines(t)[l]) + 1, lines(t)[l].length)), steps: ['cmd-left'] } },
  'cmd-right': r => { const t = snippet(r), l = randLine(r, t); return { title: L('Move to line end'), start: at(t, l, codeCol(r, lines(t)[l])), steps: ['cmd-right'] } },
  'cmd-up': r => { const t = snippet(r, 5, 9), l = int(r, 1, lines(t).length - 1); return { title: L('Move to file start'), start: at(t, l, codeCol(r, lines(t)[l])), steps: ['cmd-up'] } },
  'cmd-down': r => { const t = snippet(r, 5, 9), l = int(r, 0, lines(t).length - 2); return { title: L('Move to file end'), start: at(t, l, codeCol(r, lines(t)[l])), steps: ['cmd-down'] } },
  'jump-bracket': r => { const t = snippet(r)
    if (/['"]/.test(t)) return null // Brackets inside strings are not matched
    const ps = [...t].flatMap((ch, i) => ('([{)]}'.includes(ch) && !'([{)]}'.includes(t[i - 1] ?? '') && matchBracket(t, i) !== null ? [i] : []))
    return ps.length ? { title: L('Jump to the matching bracket'), start: caret(t, pick(r, ps)), steps: ['jump-bracket'] } : null },
  // ----- Level 3 -----
  'ctrl-h': r => { const t = snippet(r), l = randLine(r, t), ln = lines(t)[l], o = offsetAt(t, l, codeCol(r, ln)), junk = pick(r, ['x', 'zz', ';;', 'qq', 'jjj', '..'])
    return { title: L('Delete the extra {x} left of the cursor', { x: code(junk) }), start: caret(t.slice(0, o) + junk + t.slice(o), o + junk.length), steps: times('ctrl-h', junk.length) } },
  'ctrl-d': r => { const t = snippet(r), l = randLine(r, t), ln = lines(t)[l], o = offsetAt(t, l, codeCol(r, ln)), junk = pick(r, ['x', 'zz', ';;', 'qq', 'jjj', '..'])
    return { title: L('Delete the extra {x} right of the cursor', { x: code(junk) }), start: caret(t.slice(0, o) + junk + t.slice(o), o), steps: times('ctrl-d', junk.length) } },
  'ctrl-k': r => { const t = snippet(r), l = randLine(r, t), o = offsetAt(t, l, 999), junk = pick(r, ['  # TODO: remove', '  # debug only', '; print(res)', '  # old version', ' or False'])
    return { title: L('Delete {x} from the cursor to the line end', { x: code(junk) }), start: caret(t.slice(0, o) + junk + t.slice(o), o), steps: ['ctrl-k'] } },
  'opt-backspace': r => { const t = snippet(r), l = randLine(r, t), o = offsetAt(t, l, 999), n = int(r, 1, 2), junk = ' ' + [pick(r, ['tmp', 'old', 'result']), pick(r, ['value', 'copy', 'debug'])].slice(0, n).join(' ')
    return { title: L('Delete the {n} extra words before the cursor: {x}', { n, x: code(junk) }), start: caret(t.slice(0, o) + junk + t.slice(o), o + junk.length), steps: times('opt-backspace', n) } },
  'cmd-backspace': r => { const t = snippet(r), l = randLine(r, t), b = offsetAt(t, l, 0), junk = pick(r, ['# old: ', '>>> ', 'print(res); ', '# TODO ', 'debug = 1; '])
    return { title: L('Delete from the cursor to the line start to remove {x}', { x: code(junk) }), start: caret(t.slice(0, b) + junk + t.slice(b), b + junk.length), steps: ['cmd-backspace'] } },
  'delete-line': r => { const t = snippet(r), l = int(r, 1, lines(t).length - 1), ls = lines(t), junk = ' '.repeat(indentOf(ls[l])) + pick(r, ['print(nums)', 'print("debug")', 'breakpoint()', '# remove me', 'tmp = 0'])
    ls.splice(l, 0, junk); const u = ls.join('\n'); return { title: L('Delete the line {x}', { x: code(junk) }), start: at(u, l, codeCol(r, junk)), steps: ['delete-line'] } },
  // ----- Level 4 -----
  'shift-left': r => { const t = snippet(r), l = randLine(r, t), ln = lines(t)[l], n = int(r, 1, 5); return ln.length - indentOf(ln) < n ? null : { title: L('Select {n} characters to the left', { n }), start: at(t, l, int(r, indentOf(ln) + n, ln.length)), steps: times('shift-left', n) } },
  'shift-right': r => { const t = snippet(r), l = randLine(r, t), ln = lines(t)[l], n = int(r, 1, 5); return ln.length - indentOf(ln) < n ? null : { title: L('Select {n} characters to the right', { n }), start: at(t, l, int(r, indentOf(ln), ln.length - n)), steps: times('shift-right', n) } },
  'shift-up': r => { const t = snippet(r, 4), n = int(r, 1, 2), l = int(r, n, lines(t).length - 1); return { title: L('Extend the selection up {n} lines', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('shift-up', n) } },
  'shift-down': r => { const t = snippet(r, 4), n = int(r, 1, 2), l = int(r, 0, lines(t).length - 1 - n); return { title: L('Extend the selection down {n} lines', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('shift-down', n) } },
  'opt-shift-left': r => { const t = snippet(r), l = randLine(r, t), n = int(r, 1, 3); return { title: L('Select {n} words to the left', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('opt-shift-left', n) } },
  'opt-shift-right': r => { const t = snippet(r), l = randLine(r, t), n = int(r, 1, 3); return { title: L('Select {n} words to the right', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('opt-shift-right', n) } },
  'cmd-shift-left': r => { const t = snippet(r), l = randLine(r, t), ln = lines(t)[l]; return { title: L('Select from the cursor to the line start'), start: at(t, l, int(r, indentOf(ln) + 1, ln.length)), steps: ['cmd-shift-left'] } },
  'cmd-shift-right': r => { const t = snippet(r), l = randLine(r, t), ln = lines(t)[l]; return { title: L('Select from the cursor to the line end'), start: at(t, l, int(r, indentOf(ln), ln.length - 1)), steps: ['cmd-shift-right'] } },
  'cmd-d': r => { const tp = pick(r, TOPICS), w = tp.rename[0], occ = occurrences(tp.code, w), n = int(r, 2, Math.min(4, occ.length)), i = int(r, 0, occ.length - n)
    return { title: L('Select {n} occurrences of {x}', { n, x: code(w) }), start: caret(tp.code, occ[i] + int(r, 0, w.length)), steps: times('cmd-d', n), check: 'both' } },
  // ----- Level 5 -----
  'line-below': r => newLine(r, 'line-below'),
  'line-above': r => { const t = snippet(r), l = randLine(r, t), ins = pick(r, ['# step 1', 'ans = 0', 'count = 0', 'n = len(nums)', 'print(res)'])
    return { title: L('Insert a line above and type {x}', { x: code(ins) }), start: at(t, l, codeCol(r, lines(t)[l])), steps: ['line-above', type(ins)] } },
  'move-up': r => { const t = snippet(r, 4), n = int(r, 1, 2), l = int(r, 0, lines(t).length - 1 - n), ls = lines(t), [x] = ls.splice(l, 1); ls.splice(l + n, 0, x)
    return { title: L('Move {x} up {n} lines', { x: code(x), n }), start: at(ls.join('\n'), l + n, codeCol(r, x)), steps: times('move-up', n) } },
  'move-down': r => { const t = snippet(r, 4), n = int(r, 1, 2), l = int(r, n, lines(t).length - 1), ls = lines(t), [x] = ls.splice(l, 1); ls.splice(l - n, 0, x)
    return { title: L('Move {x} down {n} lines', { x: code(x), n }), start: at(ls.join('\n'), l - n, codeCol(r, x)), steps: times('move-down', n) } },
  'copy-up': r => { const t = snippet(r), l = randLine(r, t), n = int(r, 1, 2); return { title: L('Copy the current line up {n} times', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('copy-up', n), check: 'both' } },
  'copy-down': r => { const t = snippet(r), l = randLine(r, t), n = int(r, 1, 2); return { title: L('Copy the current line down {n} times', { n }), start: at(t, l, codeCol(r, lines(t)[l])), steps: times('copy-down', n), check: 'both' } },
  comment: r => { const t = snippet(r), l = randLine(r, t), ls = lines(t), c0 = codeCol(r, ls[l])
    if (r() < 0.5) return { title: L('Comment out {x}', { x: code(ls[l]) }), start: at(t, l, c0), steps: ['comment'] }
    const i = indentOf(ls[l]); ls[l] = ls[l].slice(0, i) + '# ' + ls[l].slice(i); return { title: L('Uncomment {x}', { x: code(ls[l]) }), start: at(ls.join('\n'), l, c0 + 2), steps: ['comment'] } },
  tab: r => { const t = snippet(r), ls = lines(t), ks = ls.flatMap((x, i) => (indentOf(x) >= 4 ? [i] : [])); if (!ks.length) return null
    const l = pick(r, ks), n = int(r, 1, indentOf(ls[l]) / 4); ls[l] = ls[l].slice(4 * n); return { title: L('Indent the current line {n} levels', { n }), start: at(ls.join('\n'), l, indentOf(ls[l])), steps: times('tab', n) } },
  outdent: r => { const t = snippet(r), ls = lines(t), l = randLine(r, t), n = int(r, 1, 2); ls[l] = '    '.repeat(n) + ls[l]
    return { title: L('Outdent the current line {n} levels', { n }), start: at(ls.join('\n'), l, codeCol(r, ls[l])), steps: times('outdent', n) } },
  undo: r => { const t = snippet(r), l = randLine(r, t), ls = lines(t), base = at(t, l, ls[l].length), bad = [...ls]; bad.splice(l, 1)
    const u = bad.join('\n'); return { title: L('{x} was deleted by mistake. Undo it', { x: code(ls[l]) }), base, start: at(u, Math.min(l, bad.length - 1), 0), steps: ['undo'] } },
}

function newLine(r: Rng, key: string): Raw {
  const t = snippet(r), l = randLine(r, t), ins = pick(r, ['ans = 0', 'count += 1', 'n = len(nums)', 'print(res)', 'left += 1', 'seen = set()'])
  return { title: L('Insert a line below and type {x}', { x: code(ins) }), start: at(t, l, codeCol(r, lines(t)[l])), steps: [key, type(ins)] }
}

// ----- Level 6 -----
const V = { arr: ['nums', 'path', 'stack', 'dp', 'grid', 'words'], i: ['i', 'j', 'left', 'mid', 'right'], out: ['res', 'ans', 'path', 'queue'] }
const PAIR_TYPED = ['nums[i]', '(x, y)', 'len(nums)', '[0] * n', '"yes"', "seen['a']", 'max(a, b)', '[i, j]', '{x: 1}', 'dp[i - 1]']
/** Generates code with the cursor in the innermost brackets: [left part, run of closers, rest of the line] */
function nested(r: Rng): [string, string, string] {
  const a = pick(r, V.arr), i = pick(r, V.i), o = pick(r, V.out)
  return pick(r, [
    [`${o}.append(${a}[${i}`, '])', ''], [`${o}.append((${i}, ${a}[${i}`, ']))', ''], [`print(len(${a}`, '))', ''],
    [`for ${i} in range(len(${a}`, '))', ':'], [`total = sum(${a}[:${i}`, '])', ' + 1'], [`${o} = max(${o}, len(${a}`, '))', ''],
    [`${o} = [${a}[${i}`, ']]', ''], [`${o}.extend(list(set(${a}`, ')))', ''], [`visited.add((${i}, tuple(${a}`, ')))', ''],
    [`memo["${a}`, '"]', ' = 0'], [`${o} = sorted(${a}, key=lambda x: (x[0], x[1`, '])', ')'], [`if (${i} + len(${a}`, '))', ' > 0:'],
  ] as [string, string, string][])
}
const G6: Record<string, Gen> = {
  'pair-close': r => { const [l, close, rest] = nested(r)
    return { title: L('Type {x} to jump out {n} levels', { x: code(close), n: close.length }), start: caret(l + close + rest, l.length), steps: [type(close)], check: 'both' } },
  'ctrl-f': r => {
    const [l, close, rest] = nested(r), n = int(r, 1, close.length)
    if (r() < 0.25) return { kind: 'free', title: L('Type `len(nums)` inside range, then jump out of the outer bracket'), start: parse(`for ${pick(r, ['i', 'j', 'idx', '_'])} in range(|):`), steps: [type('len(nums)'), 'ctrl-f'], check: 'both' }
    return { title: n > 1 ? L('Jump out of {n} levels of brackets', { n }) : L('Jump out of one bracket'), start: caret(l + close + rest, l.length), steps: times('ctrl-f', n) } },
  'ctrl-b': r => { const [l, close, rest] = nested(r), n = int(r, 1, close.length); return { title: L('Move back left {n} levels, inside the brackets', { n }), start: caret(l + close + rest, l.length + n), steps: times('ctrl-b', n) } },
  'ctrl-e': r => { const [l, close, rest] = nested(r)
    if (r() < 0.08) return { title: L('Move the cursor to the line end'), start: parse('res.append(nums[i|])'), steps: ['ctrl-e'] }
    return { title: L('Skip all closing brackets and go to the line end'), start: caret(l + close + rest, l.length), steps: ['ctrl-e'] } },
  'pair-open': r => { const typed = pick(r, PAIR_TYPED), host = pick(r, ['print(|)', 'res = |', 'queue.append(|)', 'return |', 'total += |', 'path = [|]', 'check(|)'])
    return { title: L('Type {x}. The closing side is added for you', { x: code(typed) }), start: parse(host), steps: [type(typed)], check: 'both' } },
  tabout: r => { const [l, close, rest] = nested(r), n = int(r, 1, close.length); return { title: L('Jump out {n} levels with TabOut', { n }), start: caret(l + close + rest, l.length), steps: times('tabout', n) } },
}

// ----- Level 7 -----
/** Breadth-first search for the path with the fewest keys, used both for creating tasks and for live hints */
export function shortestPath(from: State, to: number, c: KeyConfig): string[] | null {
  const ids = ['ctrl-f', 'ctrl-b', 'ctrl-p', 'ctrl-n', 'ctrl-a', 'ctrl-e', 'opt-left', 'opt-right', 'cmd-left', 'cmd-right', 'cmd-up', 'cmd-down'].filter(i => isAvailable(i, c))
  const seen = new Set<string>()
  let layer: { s: State; path: string[] }[] = [{ s: { ...from, sels: [from.sels[0]] }, path: [] }]
  for (let depth = 0; depth < 24 && layer.length; depth++) {
    const next: typeof layer = []
    for (const { s, path } of layer) {
      if (s.sels[0].h === to && s.sels[0].a === to) return path
      for (const id of ids) {
        const n = exec(s, commandOf(id, c)), k = n.sels[0].h + '|' + (n.sticky ?? '')
        if (!seen.has(k)) { seen.add(k); next.push({ s: n, path: [...path, id] }) }
      }
    }
    layer = next
  }
  return null
}

export const L7_KINDS = ['move', 'fill', 'hop', 'rename', 'wrong', 'word', 'copy'] as const
function level7(r: Rng, c: KeyConfig, kind = pick(r, L7_KINDS), tp = pick(r, TOPICS)): [string, Raw] | null {
  const t = tp.code, ls = lines(t), topic: Text = () => `${tr(tp.name)} · ${tr(tp.title)}`, free = { kind: 'free' as const, topic }
  if (kind === 'move') {
    const from = at(t, randLine(r, t), 99), l = randLine(r, t), b = offsetAt(t, l, 0)
    from.sels = caret(t, int(r, 0, t.length)).sels
    // The target is a word boundary or the end of a line
    const ends = [...ls[l].matchAll(/\w+/g)].flatMap(m => [b + m.index, b + m.index + m[0].length]).concat(b + ls[l].length)
    const to = pick(r, ends), path = shortestPath(from, to, c)
    if (!path || path.length < 2 || path.length > 8) return null
    return [path[path.length - 1], { ...free, title: L('Move to the target on line {l} ({n} keys at best)', { l: l + 1, n: path.length }), start: from, steps: path }]
  }
  if (kind === 'fill') {
    const f = pick(r, tp.fill), rest = ls.filter((_, i) => i !== f.line), prev = rest[f.line - 1], u = rest.join('\n')
    const below = isAvailable('line-below', c)
    const alt = (f.alt ?? []).map(x => ls.map((y, i) => (i === f.line ? x : y)).join('\n'))
    return [below ? 'line-below' : 'ctrl-e', { ...free, title: () => tr('Add the missing code below this line: {x}', { x: tr(f.hint) }), start: at(u, f.line - 1, codeCol(r, prev)), altTexts: alt, check: 'text',
      steps: [...(below ? ['line-below'] : prev.length ? ['ctrl-e', 'enter'] : ['enter']), type(ls[f.line].trim())] }]
  }
  if (kind === 'hop') {
    const [l, inner] = pick(r, tp.hop), b = offsetAt(t, l, 0), k = ls[l].indexOf('(' + inner + ')'), i = b + (k >= 0 ? k : ls[l].indexOf('[' + inner + ']')) + 1
    const u = t.slice(0, i) + t.slice(i + inner.length)
    return ['ctrl-e', { ...free, title: L('Type {x} inside the brackets, then go to the line end', { x: code(inner) }), start: caret(u, i), steps: [type(inner), 'ctrl-e'], check: 'both' }]
  }
  if (kind === 'rename') {
    const [a, z] = tp.rename, occ = occurrences(t, a)
    return ['cmd-d', { ...free, title: L('Rename all {n} occurrences of {a} to {b}', { n: occ.length, a: code(a), b: code(z) }), start: caret(t, occ[0] + int(r, 0, a.length)), steps: [...times('cmd-d', occ.length), type(z)], check: 'text' }]
  }
  if (kind === 'wrong') {
    const [l, bad] = pick(r, tp.wrong), m = /(\w+)(\W*)$/.exec(ls[l])!, good = m[1]
    ls[l] = ls[l].slice(0, m.index) + bad + m[2]
    const u = ls.join('\n')
    return ['opt-backspace', { ...free, title: L('Change the {a} before the cursor to {b}', { a: code(bad), b: code(good) }), start: at(u, l, m.index + bad.length), steps: ['opt-backspace', type(good)], check: 'text' }]
  }
  if (kind === 'word') {
    const l = randLine(r, t), junk = pick(r, [' tmp', ' extra', ' old']); ls[l] += junk
    return ['opt-backspace', { topic, title: L('Delete the extra word {x} with one shortcut', { x: code(junk) }), start: at(ls.join('\n'), l, 999), steps: ['opt-backspace'] }]
  }
  const l = int(r, 1, ls.length - 1)
  return ['copy-down', { topic, title: L('Copy the current line down once'), start: at(t, l, codeCol(r, ls[l])), steps: ['copy-down'], check: 'both' }]
}

export function focusesOf(level: number, c: KeyConfig): string[] {
  const ids = level === 6 ? Object.keys(G6) : level === 7 ? [...L7_KINDS] : TRAINABLE.filter(s => s.level === level).map(s => s.id)
  return ids.filter(i => level === 7
    ? !(i === 'rename' && !isAvailable('cmd-d', c)) && !(i === 'copy' && !isAvailable('copy-down', c))
    : isAvailable(i, c))
}

/** Generates a random task; returns null when the random material does not fit, and the caller retries */
export function generate(level: number, focus: string, r: Rng, c: KeyConfig, topic?: number): Problem | null {
  if (level === 7) {
    const x = level7(r, c, focus as (typeof L7_KINDS)[number], topic === undefined ? undefined : TOPICS[topic])
    return x && build(7, x[0], x[1], c)
  }
  const raw = (level === 6 ? G6 : G)[focus](r, c)
  return raw && build(level, focus, raw, c)
}

/** Folds steps into groups for display */
export function groupSteps(steps: Step[], c: KeyConfig): { combo?: string; text?: string; id?: string; n: number }[] {
  const out: { combo?: string; text?: string; id?: string; n: number }[] = []
  for (const s of steps) {
    const last = out[out.length - 1]
    if ('ch' in s) { if (last?.text !== undefined) last.text += s.ch; else out.push({ text: s.ch, n: 1 }) }
    else if (last?.id === s.sc) last.n++
    else out.push({ id: s.sc, combo: bindingOf(s.sc, c), n: 1 })
  }
  return out
}
export { lineEnd, lineOf, lineStart }
