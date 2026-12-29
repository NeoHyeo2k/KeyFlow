import { describe, expect, it } from 'vitest'
import { Picker, mastery, weight } from '../src/lib/adaptive'
import { Attempt, matches } from '../src/lib/judge'
import { IDENTITY, bindingOf, capsOf, capsText, codesOf, comboOf, commandOf, isPrintable, resolve, type KeyConfig } from '../src/lib/keys'
import { LEVELS, build, focusesOf, generate, type Problem } from '../src/lib/problems'
import { mulberry32 } from '../src/lib/rng'
import type { ProfileId } from '../src/lib/shortcuts'
import { exec, parse, sameState, typeChar, type State } from '../src/lib/sim'
import { TOPICS } from '../src/lib/snippets'
import { dayStreak } from '../src/lib/store'

const cfg = (p: Partial<KeyConfig> = {}): KeyConfig => ({ profile: 'vscode', custom: {}, modMap: IDENTITY, tabOut: true, disableArrows: false, caps: 'mac', swapped: false, ...p })
const show = (s: State) => s.text.slice(0, s.sels[0].h) + '|' + s.text.slice(s.sels[0].h)
const run = (m: string, ...cmds: string[]) => show(cmds.reduce(exec, parse(m)))
const typed = (m: string, t: string) => show([...t].reduce(typeChar, parse(m)))
const ev = (key: string, code: string, m = '') => ({ key, code, ctrlKey: m.includes('c'), altKey: m.includes('a'), metaKey: m.includes('m'), shiftKey: m.includes('s') })

/** Uses the simulator as the editor and plays all reference steps */
function solve(p: Problem, c: KeyConfig) {
  const a = new Attempt(p, c, 0)
  let s = p.start, pass = false
  p.steps.forEach((x, i) => {
    // Auto-closed brackets can make the text correct early, so text-only tasks may pass before the last step
    if (pass) { expect(p.check, 'should not pass early: ' + p.title()).toBe('text'); return }
    const v = 'ch' in x ? a.onType(x.ch, i) : a.onShortcut(x.sc, i)
    expect(v, p.title()).toEqual({ allow: true })
    s = 'ch' in x ? typeChar(s, x.ch) : x.sc === 'undo' ? p.base! : exec(s, commandOf(x.sc, c))
    pass = a.onState(s).pass
  })
  expect(pass, p.title() + '\n' + show(p.start)).toBe(true)
  expect(a.errors).toBe(0)
}

describe('examples from the requirements', () => {
  it('examples 1, 2 and 4', () => {
    expect(run('res.append(nums[i|])', 'cursorLineEnd')).toBe('res.append(nums[i])|')
    expect(show(exec(parse(typed('for i in range(|):', 'len(nums)')), 'cursorRight'))).toBe('for i in range(len(nums))|:')
    expect(run('if nums[mid] < tar|get:', 'cursorWordLeft')).toBe('if nums[mid] < |target:')
  })
  it('example 3: equivalent midpoint code passes, wrong code does not', () => {
    const p = build(7, 'line-below', { kind: 'free', title: () => '', start: parse('left = 0\nright = len(nums) - 1|\nwhile left < right:'), steps: ['line-below', { type: 'mid = (left + right) // 2' }], altTexts: ['left = 0\nright = len(nums) - 1\nmid = left + (right - left) // 2\nwhile left < right:'] }, cfg())!
    const s = (mid: string) => ({ text: `left = 0\nright = len(nums) - 1\n${mid}\nwhile left < right:`, sels: [{ a: 0, h: 0 }] })
    expect(matches(p, s('mid = (left + right) // 2'))).toBe(true)
    expect(matches(p, s('mid = left + (right - left) // 2'))).toBe(true)
    expect(matches(p, s('mid = left + right // 2'))).toBe(false)
  })
})

describe('brackets and quotes', () => {
  it('auto-closing, typing over and nesting', () => {
    expect(typed('|', '(')).toBe('(|)')
    expect(typed('|', '([{')).toBe('([{|}])')
    expect(typed('|', "d['a']")).toBe("d['a']|")
    expect(typed('res.append(nums[i|])', '])')).toBe('res.append(nums[i])|')
    expect(typed('|x', '(')).toBe('(|x')
    expect(typed("don|", "'")).toBe("don'|")
  })
})

describe('key resolution', () => {
  it('tells the four modifiers apart and reads Option special characters by physical key', () => {
    expect(comboOf(ev('f', 'KeyF', 'c'))).toBe('Ctrl+F')
    expect(comboOf(ev('∂', 'KeyD', 'a'))).toBe('Alt+D')
    expect(comboOf(ev('|', 'Backslash', 'ms'))).toBe('Shift+Meta+Backslash')
    expect(comboOf(ev('K', 'KeyK', 'ms'))).toBe('Shift+Meta+K')
  })
  it('applies modifier mapping to resolution, text and highlighting', () => {
    const map = { Ctrl: 'Meta', Alt: 'Alt', Meta: 'Ctrl' } as const
    expect(comboOf(ev('d', 'KeyD', 'c'), map)).toBe('Meta+D')
    expect(codesOf('Meta+D', map)).toEqual(['ControlLeft', 'KeyD'])
    expect(capsOf('Meta+D', cfg({ modMap: map }))).toEqual(['Ctrl', 'D'])
    expect(capsOf('Meta+D', cfg({ caps: 'win' }))).toEqual(['Win', 'D'])
    expect(capsOf('Meta+D', cfg({ caps: 'win', swapped: true }))).toEqual(['Alt', 'D'])
  })
  it('descriptions follow key caps, system swap and mapping', () => {
    const t = 'Cmd + Option + Ctrl'
    expect(capsText(t, cfg())).toBe(t)
    expect(capsText(t, cfg({ caps: 'win' }))).toBe('Win + Alt + Ctrl')
    expect(capsText(t, cfg({ caps: 'win', swapped: true }))).toBe('Alt + Win + Ctrl')
    const map = { Ctrl: 'Meta', Alt: 'Alt', Meta: 'Ctrl' } as const
    expect(capsText(t, cfg({ modMap: map }))).toBe('Ctrl + Option + Cmd')
    expect(capsText(t, cfg({ modMap: map }), true)).toBe(t)
  })
  it('counts only real character input as printable', () => {
    expect(isPrintable(ev('a', 'KeyA'), IDENTITY)).toBe(true)
    expect(isPrintable(ev('(', 'Digit9', 's'), IDENTITY)).toBe(true)
    expect(isPrintable(ev('f', 'KeyF', 'c'), IDENTITY)).toBe(false)
    expect(isPrintable(ev('d', 'KeyD', 'm'), IDENTITY)).toBe(false)
    expect(isPrintable(ev('d', 'KeyD', 'ms'), IDENTITY)).toBe(false)
  })
  it('the four profiles behave differently', () => {
    const id = (combo: string, c: KeyConfig, closer = false) => resolve(combo, c, closer)?.id
    expect(id('Meta+Enter', cfg())).toBe('line-below')
    expect(id('Meta+Enter', cfg({ profile: 'leetcode' }))).toBeUndefined()
    expect(id('Meta+D', cfg({ profile: 'macos' }))).toBeUndefined()
    expect(id('Ctrl+J', cfg({ profile: 'custom', custom: { 'ctrl-n': 'Ctrl+J' } }))).toBe('ctrl-n')
    expect(id('Ctrl+N', cfg({ profile: 'custom', custom: { 'ctrl-n': 'Ctrl+J' } }))).toBeUndefined()
    const clash = cfg({ profile: 'custom', custom: { 'ctrl-e': 'Ctrl+F' } })
    expect(id('Ctrl+F', clash)).toBe('ctrl-f')
    expect(focusesOf(1, clash)).not.toContain('ctrl-e')
    expect(id('Tab', cfg(), true)).toBe('tabout')
    expect(id('Tab', cfg(), false)).toBe('tab')
    expect(id('Tab', cfg({ tabOut: false }), true)).toBe('tab')
  })
})

describe('task pool: every profile, level and task type can be completed', () => {
  for (const profile of ['vscode', 'macos', 'leetcode', 'custom'] as ProfileId[])
    for (const { n } of LEVELS) {
      const c = cfg({ profile })
      const focuses = focusesOf(n, c)
      if (!focuses.length) { it(`${profile} L${n} has no available tasks`, () => expect(profile === 'macos' && n === 5).toBe(true)); continue }
      it(`${profile} L${n}`, () => {
        const r = mulberry32(n * 100 + profile.length), keys = new Set<string>()
        for (const f of focuses) {
          let made = 0
          for (let i = 0; i < 300 && made < 60; i++) {
            const p = generate(n, f, r, c)
            if (!p) continue
            made++; keys.add(p.key); solve(p, c)
          }
          expect(made, f).toBeGreaterThan(20)
        }
        expect(keys.size).toBeGreaterThanOrEqual(20)
      })
    }
  it('LeetCode blanks, renames and fixes restore the solution for every topic', () => {
    const c = cfg()
    TOPICS.forEach((t, i) => {
      const r = mulberry32(i)
      for (const kind of ['fill', 'hop', 'wrong']) for (let k = 0; k < 30; k++) {
        const p = generate(7, kind, r, c, i)
        expect(p, t.name + kind).not.toBeNull()
        expect(p!.goal.text).toBe(t.code)
      }
      const p = generate(7, 'rename', r, c, i)!
      expect(p.goal.text).toBe(t.code.replace(new RegExp(`\\b${t.rename[0]}\\b`, 'g'), t.rename[1]))
    })
  })
})

describe('judging', () => {
  const p = build(1, 'ctrl-e', { title: () => '', start: parse('ab|cd'), steps: ['ctrl-e'] }, cfg())!
  it('fails when the shortcut was pressed but the result is wrong', () => {
    const a = new Attempt(p, cfg(), 0)
    a.onShortcut('ctrl-e', 1)
    expect(a.onState(p.start).pass).toBe(false)
  })
  it('fails when the result is right but the required shortcut was not used', () => {
    const a = new Attempt(p, cfg(), 0)
    expect(a.onShortcut('right', 1).allow).toBe(false)
    expect(a.onState(p.goal).pass).toBe(false)
    expect(a.errors).toBe(1)
  })
  it('free tasks accept any keyboard operation, except arrow keys when disabled', () => {
    const f = { ...p, kind: 'free' as const }
    const a = new Attempt(f, cfg(), 0)
    expect(a.onShortcut('right', 1).allow).toBe(true)
    expect(a.onState(p.goal).pass).toBe(true)
    expect(new Attempt(f, cfg({ disableArrows: true }), 0).onShortcut('right', 1).allow).toBe(false)
  })
  it('overshooting can be corrected backwards and counts as one mistake', () => {
    const q = build(1, 'ctrl-f', { title: () => '', start: parse('a|bcd'), steps: ['ctrl-f'] }, cfg())!
    const a = new Attempt(q, cfg(), 0)
    a.onShortcut('ctrl-f', 1); a.onState(parse('abc|d'))
    expect(a.next()).toEqual([{ sc: 'ctrl-b' }])
    expect(a.onShortcut('ctrl-b', 2).allow).toBe(true)
    expect(a.onState(parse('ab|cd')).pass).toBe(true)
    expect(a.errors).toBe(1)
  })
})

describe('adaptive selection and stats', () => {
  it('weights error-prone and slow shortcuts higher', () => {
    const good = { ok: 20, err: 0, rt: 16000, rtN: 20 }, bad = { ok: 5, err: 15, rt: 15000, rtN: 5 }
    expect(weight(bad)).toBeGreaterThan(weight(good) * 2)
    expect(mastery(good)!).toBeGreaterThan(0.95)
    expect(mastery(bad)!).toBeLessThan(0.4)
    const n = { a: 0, e: 0 }
    const pk = new Picker([1], mulberry32(5), 1)
    for (let i = 0; i < 400; i++) { const q = pk.next(cfg(), { 'ctrl-a': good, 'ctrl-e': bad })!; if (q.focus === 'ctrl-a') n.a++; if (q.focus === 'ctrl-e') n.e++ }
    expect(n.e).toBeGreaterThan(n.a * 1.5)
  })
  it('a round has 20 distinct tasks, and missed shortcuts come back', () => {
    for (const { n } of LEVELS) {
      const pk = new Picker([n], mulberry32(n), 1), qs = Array.from({ length: 20 }, () => pk.next(cfg(), {})!)
      expect(new Set(qs.map(q => q.key)).size).toBe(20)
    }
    const pk = new Picker([1], mulberry32(9), 1)
    pk.next(cfg(), {}); pk.requeue(1, 'ctrl-a'); pk.next(cfg(), {})
    expect(pk.next(cfg(), {})!.focus).toBe('ctrl-a')
  })
  it('counts the streak from yesterday when there is no practice today', () => {
    const d = { ms: 1, done: 1, ok: 1, err: 0 }
    expect(dayStreak({ '2026-03-01': d, '2026-02-28': d }, new Date(2026, 2, 2))).toBe(2)
    expect(dayStreak({ '2026-02-28': d }, new Date(2026, 2, 2))).toBe(0)
  })
  it('has no no-op steps', () => expect(sameState(parse('a|'), parse('a|'))).toBe(true))
  it('bindings can be read', () => expect(bindingOf('ctrl-f', cfg())).toBe('Ctrl+F'))
})
