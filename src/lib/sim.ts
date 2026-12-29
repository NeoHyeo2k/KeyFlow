/**
 * A pure-function editor model that replicates the Monaco commands used in practice.
 * It only derives target states and reference paths; during practice Monaco runs the real commands.
 * The e2e tests compare the two task by task to keep their semantics identical.
 */
export interface Sel { a: number; h: number } // anchor / head offsets
export interface State { text: string; sels: Sel[]; sticky?: number }

export const caret = (text: string, at: number): State => ({ text, sels: [{ a: at, h: at }] })

/** Parses code with | markers */
export function parse(marked: string): State {
  const i = marked.indexOf('|')
  if (i < 0) throw new Error('Missing cursor marker: ' + marked)
  return caret(marked.slice(0, i) + marked.slice(i + 1), i)
}

export const lineStart = (t: string, o: number) => t.lastIndexOf('\n', o - 1) + 1
export const lineEnd = (t: string, o: number) => { const i = t.indexOf('\n', o); return i < 0 ? t.length : i }
export const lineOf = (t: string, o: number) => { let n = 0; for (let i = 0; i < o; i++) if (t[i] === '\n') n++; return n }
export function offsetAt(t: string, line: number, col: number) {
  const ls = t.split('\n')
  const l = Math.max(0, Math.min(line, ls.length - 1))
  let o = 0
  for (let i = 0; i < l; i++) o += ls[i].length + 1
  return o + Math.min(col, ls[l].length)
}

const SEPS = '`~!@#$%^&*()-=+[{]}\\|;:\'",.<>/?'
const cls = (c: string) => (c === ' ' || c === '\t' ? 1 : SEPS.includes(c) ? 2 : 0) // 0 word, 1 whitespace, 2 separator

function prevWord(line: string, col: number) {
  let i = col
  while (i > 0 && cls(line[i - 1]) === 1) i--
  if (i === 0) return null
  const k = cls(line[i - 1])
  let s = i
  while (s > 0 && cls(line[s - 1]) === k) s--
  while (i < line.length && cls(line[i]) === k) i++ // When the cursor is inside a word, the word end extends past the cursor
  return { start: s, end: i, k, next: s > 0 ? cls(line[s - 1]) : 1 } // next: class of the next character in the scan direction
}
function nextWord(line: string, col: number) {
  let i = col
  while (i < line.length && cls(line[i]) === 1) i++
  if (i >= line.length) return null
  const k = cls(line[i])
  let e = i
  while (e < line.length && cls(line[e]) === k) e++
  return { start: i, end: e, k, next: e < line.length ? cls(line[e]) : 1 }
}

function wordLeft(t: string, o: number) {
  if (o === 0) return 0
  let ls = lineStart(t, o)
  if (o === ls) { o--; ls = lineStart(t, o) }
  const line = t.slice(ls, lineEnd(t, o))
  let w = prevWord(line, o - ls)
  if (w && w.k === 2 && w.end - w.start === 1 && w.next === 0) w = prevWord(line, w.start)
  return ls + (w ? w.start : 0)
}
function wordEndRight(t: string, o: number) {
  if (o === t.length) return o
  if (o === lineEnd(t, o)) o++
  const ls = lineStart(t, o), le = lineEnd(t, o)
  const line = t.slice(ls, le)
  let w = nextWord(line, o - ls)
  if (w && w.k === 2 && w.end - w.start === 1 && w.next === 0) w = nextWord(line, w.end)
  return w ? ls + w.end : le
}

function vertical(t: string, o: number, d: number, sticky?: number) {
  const l = lineOf(t, o), col = sticky ?? o - lineStart(t, o)
  const last = lineOf(t, t.length)
  if (l + d < 0) return { o: 0, sticky: 0 }
  if (l + d > last) return { o: t.length, sticky: t.length - lineStart(t, t.length) }
  return { o: offsetAt(t, l + d, col), sticky: col }
}

const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" }
const CLOSERS = ')]}'
export const isCloser = (c: string | undefined) => !!c && ')]}"\''.includes(c)

export function matchBracket(t: string, o: number): number | null {
  // Same as Monaco: the bracket right of the cursor first, then the one on the left
  for (const p of [o, o - 1]) {
    const c = t[p]
    if (!c) continue
    if ('([{'.includes(c)) {
      let d = 0
      for (let i = p; i < t.length; i++) {
        if ('([{'.includes(t[i])) d++
        else if (CLOSERS.includes(t[i]) && --d === 0) return i
      }
    } else if (CLOSERS.includes(c)) {
      let d = 0
      for (let i = p; i >= 0; i--) {
        if (CLOSERS.includes(t[i])) d++
        else if ('([{'.includes(t[i]) && --d === 0) return i
      }
    }
  }
  return null
}

const inPair = (t: string, o: number) => o > 0 && PAIRS[t[o - 1]] !== undefined && PAIRS[t[o - 1]] === t[o]
const lo = (s: Sel) => Math.min(s.a, s.h)
const hi = (s: Sel) => Math.max(s.a, s.h)

/** Replaces every selection once, taking care of multi-cursor offsets */
function edit(st: State, f: (s: Sel) => { from: number; to: number; ins: string; sel?: [number, number] }): State {
  let text = '', last = 0
  const sels: Sel[] = []
  for (const s of [...st.sels].sort((x, y) => lo(x) - lo(y))) {
    const e = f(s)
    text += st.text.slice(last, e.from)
    const base = text.length
    text += e.ins
    last = e.to
    const [a, h] = e.sel ?? [e.ins.length, e.ins.length]
    sels.push({ a: base + a, h: base + h })
  }
  return { text: text + st.text.slice(last), sels }
}

function typeInto(st: State, c: string): State {
  const t = st.text
  return edit(st, s => {
    if (s.a !== s.h) {
      const inner = t.slice(lo(s), hi(s))
      if (PAIRS[c]) return { from: lo(s), to: hi(s), ins: c + inner + PAIRS[c], sel: [1, 1 + inner.length] }
      return { from: lo(s), to: hi(s), ins: c }
    }
    const o = s.h, next = t[o], prev = t[o - 1]
    if (isCloser(c) && next === c) return { from: o, to: o + 1, ins: c }
    if (PAIRS[c]) {
      const quote = c === '"' || c === "'"
      const before = (quote ? '' : '\'"`') + ';:.,=}])> \n\t'
      const inString = quote && (t.slice(lineStart(t, o), o).split(c).length - 1) % 2 === 1
      if ((next === undefined || before.includes(next)) && !(quote && prev !== undefined && prev !== '\n' && cls(prev) === 0) && !inString)
        return { from: o, to: o, ins: c + PAIRS[c], sel: [1, 1] }
    }
    return { from: o, to: o, ins: c }
  })
}

const BLOCK = /^\s*(?:def|class|for|if|elif|else|while|try|with|finally|except|async|match|case).*?:\s*$/
function newlineIndent(t: string, o: number) {
  const before = t.slice(lineStart(t, o), o)
  return /^\s*/.exec(before)![0] + (BLOCK.test(before) ? '    ' : '')
}

function lineRange(st: State) {
  const s = st.sels[0]
  const from = lineStart(st.text, lo(s))
  let to = lineEnd(st.text, hi(s))
  if (lo(s) !== hi(s) && hi(s) === lineStart(st.text, hi(s))) to = hi(s) - 1
  return { from, to }
}
const shift = (st: State, text: string, d: number): State => ({ text, sels: st.sels.map(s => ({ a: s.a + d, h: s.h + d })) })

/** Transforms line by line and moves the selections along. f returns [column, delete length, inserted text] */
function eachLine(st: State, f: (line: string) => [number, number, string] | null): State {
  const { from, to } = lineRange(st)
  const lines = st.text.slice(from, to).split('\n')
  const edits: { at: number; del: number; ins: string }[] = []
  let o = from
  for (const l of lines) {
    const e = f(l)
    if (e) edits.push({ at: o + e[0], del: e[1], ins: e[2] })
    o += l.length + 1
  }
  const map = (p: number) => {
    let d = 0
    for (const e of edits) if (p >= e.at + e.del) d += e.ins.length - e.del
    else if (p > e.at) d += e.at - p + e.ins.length
    return p + d
  }
  let text = st.text
  for (const e of edits.reverse()) text = text.slice(0, e.at) + e.ins + text.slice(e.at + e.del)
  edits.reverse()
  return { text, sels: st.sels.map(s => ({ a: map(s.a), h: map(s.h) })) }
}

function move(st: State, select: boolean, f: (o: number, s: Sel) => number): State {
  return { text: st.text, sels: st.sels.map(s => { const h = f(s.h, s); return { a: select ? s.a : h, h } }) }
}

/** Runs one command (ids match Monaco command ids); undefined means the simulator does not support it */
export function exec(st: State, cmd: string): State {
  const t = st.text
  const select = cmd.endsWith('Select')
  const base = select ? cmd.slice(0, -6) : cmd
  switch (base) {
    case 'cursorRight': return move(st, select, (o, s) => (!select && s.a !== s.h ? hi(s) : Math.min(t.length, o + 1)))
    case 'cursorLeft': return move(st, select, (o, s) => (!select && s.a !== s.h ? lo(s) : Math.max(0, o - 1)))
    case 'cursorUp':
    case 'cursorDown': {
      const s = st.sels[0]
      const v = vertical(t, s.h, base === 'cursorUp' ? -1 : 1, st.sticky)
      return { text: t, sels: [{ a: select ? s.a : v.o, h: v.o }], sticky: v.sticky }
    }
    case 'cursorLineStart': return move(st, select, o => lineStart(t, o))
    case 'cursorLineEnd':
    case 'cursorEnd': return move(st, select, o => lineEnd(t, o))
    case 'cursorHome': return move(st, select, o => {
      const s = lineStart(t, o)
      const first = s + /^\s*/.exec(t.slice(s, lineEnd(t, o)))![0].length
      return o === first ? s : first
    })
    case 'cursorWordLeft': return move(st, select, o => wordLeft(t, o))
    case 'cursorWordEndRight': return move(st, select, o => wordEndRight(t, o))
    case 'cursorTop': return move(st, select, () => 0)
    case 'cursorBottom': return move(st, select, () => t.length)
    case 'editor.action.jumpToBracket': return move(st, false, o => matchBracket(t, o) ?? o)
    case 'editor.action.selectAll': return { text: t, sels: [{ a: 0, h: t.length }] }
    case 'deleteLeft': return edit(st, s => s.a !== s.h ? { from: lo(s), to: hi(s), ins: '' }
      : inPair(t, s.h) ? { from: s.h - 1, to: s.h + 1, ins: '' } : { from: Math.max(0, s.h - 1), to: s.h, ins: '' })
    case 'deleteRight': return edit(st, s => ({ from: lo(s), to: s.a !== s.h ? hi(s) : Math.min(t.length, s.h + 1), ins: '' }))
    case 'deleteAllRight': return edit(st, s => {
      const e = lineEnd(t, s.h)
      return { from: lo(s), to: s.a !== s.h ? hi(s) : e === s.h ? Math.min(t.length, e + 1) : e, ins: '' }
    })
    case 'deleteAllLeft': return edit(st, s => {
      const b = lineStart(t, s.h)
      return { from: s.a !== s.h ? lo(s) : b === s.h ? Math.max(0, b - 1) : b, to: hi(s), ins: '' }
    })
    case 'deleteWordLeft': return edit(st, s => {
      if (s.a !== s.h) return { from: lo(s), to: hi(s), ins: '' }
      if (inPair(t, s.h)) return { from: s.h - 1, to: s.h + 1, ins: '' }
      const b = lineStart(t, s.h), line = t.slice(b, s.h)
      const ws = line.length - line.trimEnd().length
      if (ws >= 2) return { from: s.h - ws, to: s.h, ins: '' }
      const w = prevWord(line, line.length)
      return { from: w ? b + w.start : line ? b : Math.max(0, b - 1), to: s.h, ins: '' }
    })
    case 'editor.action.deleteLines': {
      const { from, to } = lineRange(st)
      const col = st.sels[0].h - lineStart(t, st.sels[0].h)
      const last = to === t.length
      const text = last ? t.slice(0, Math.max(0, from - 1)) : t.slice(0, from) + t.slice(to + 1)
      const l = Math.max(0, lineOf(t, from) - (last && from > 0 ? 1 : 0))
      return caret(text, offsetAt(text, l, col))
    }
    case 'editor.action.addSelectionToNextFindMatch': {
      const s = st.sels[0]
      if (s.a === s.h) {
        let a = s.h, h = s.h
        while (a > 0 && t[a - 1] !== '\n' && cls(t[a - 1]) === 0) a--
        while (h < t.length && t[h] !== '\n' && cls(t[h]) === 0) h++
        return { text: t, sels: [{ a, h }] }
      }
      const word = t.slice(lo(s), hi(s))
      const occ = occurrences(t, word)
      const have = new Set(st.sels.map(lo))
      const lastSel = lo(st.sels[st.sels.length - 1])
      const next = [...occ.filter(o => o > lastSel), ...occ.filter(o => o <= lastSel)].find(o => !have.has(o))
      if (next === undefined) return st
      return { text: t, sels: [...st.sels, { a: next, h: next + word.length }] }
    }
    case 'editor.action.insertLineAfter': {
      const e = lineEnd(t, st.sels[0].h)
      const ins = '\n' + newlineIndent(t, e)
      return caret(t.slice(0, e) + ins + t.slice(e), e + ins.length)
    }
    case 'editor.action.insertLineBefore': {
      const b = lineStart(t, st.sels[0].h)
      const ind = b === 0 ? '' : newlineIndent(t, b - 1)
      return caret(t.slice(0, b) + ind + '\n' + t.slice(b), b + ind.length)
    }
    case 'editor.action.moveLinesUpAction': {
      const { from, to } = lineRange(st)
      if (from === 0) return st
      const p = lineStart(t, from - 1), prev = t.slice(p, from - 1)
      return shift(st, t.slice(0, p) + t.slice(from, to) + '\n' + prev + t.slice(to), p - from)
    }
    case 'editor.action.moveLinesDownAction': {
      const { from, to } = lineRange(st)
      if (to === t.length) return st
      const e = lineEnd(t, to + 1), next = t.slice(to + 1, e)
      return shift(st, t.slice(0, from) + next + '\n' + t.slice(from, to) + t.slice(e), next.length + 1)
    }
    case 'editor.action.copyLinesUpAction':
    case 'editor.action.copyLinesDownAction': {
      const { from, to } = lineRange(st)
      const block = t.slice(from, to)
      return shift(st, t.slice(0, to) + '\n' + block + t.slice(to), base.includes('Down') ? block.length + 1 : 0)
    }
    case 'editor.action.commentLine': {
      const { from, to } = lineRange(st)
      const lines = t.slice(from, to).split('\n').filter(l => l.trim())
      if (lines.every(l => /^\s*#/.test(l)))
        return eachLine(st, l => { const m = /^(\s*)(# ?)/.exec(l); return m ? [m[1].length, m[2].length, ''] : null })
      const ind = Math.min(...lines.map(l => /^\s*/.exec(l)![0].length))
      return eachLine(st, l => (l.trim() ? [ind, 0, '# '] : null))
    }
    case 'tab': {
      const s = st.sels[0]
      if (s.a !== s.h && t.slice(lo(s), hi(s)).includes('\n')) return eachLine(st, l => (l ? [0, 0, '    '] : null))
      return edit(st, s2 => ({ from: lo(s2), to: hi(s2), ins: ' '.repeat(4 - ((lo(s2) - lineStart(t, lo(s2))) % 4)) }))
    }
    case 'outdent': return eachLine(st, l => {
      const n = /^ */.exec(l)![0].length
      return n ? [0, n % 4 || 4, ''] : null
    })
    case 'newline': return edit(st, s => ({ from: lo(s), to: hi(s), ins: '\n' + newlineIndent(t, lo(s)) }))
    default: throw new Error('sim: unknown command ' + cmd)
  }
}

export const typeChar = typeInto

export function occurrences(t: string, word: string) {
  const out: number[] = []
  for (let i = t.indexOf(word); i >= 0; i = t.indexOf(word, i + 1)) {
    const b = t[i - 1], e = t[i + word.length]
    if ((b === undefined || b === '\n' || cls(b) !== 0) && (e === undefined || e === '\n' || cls(e) !== 0)) out.push(i)
  }
  return out
}

const key = (s: State) => s.sels.map(x => `${lo(x)}-${hi(x)}`).sort().join()
export const sameSels = (a: State, b: State) => key(a) === key(b)
export const sameState = (a: State, b: State) => a.text === b.text && sameSels(a, b)
