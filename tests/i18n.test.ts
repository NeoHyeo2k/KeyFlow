import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Attempt } from '../src/lib/judge'
import { IDENTITY, type KeyConfig } from '../src/lib/keys'
import { detectLang, getLang, setLang, t } from '../src/lib/i18n'
import { LEVELS, focusesOf, generate } from '../src/lib/problems'
import { mulberry32 } from '../src/lib/rng'

const c: KeyConfig = { profile: 'vscode', custom: {}, modMap: IDENTITY, tabOut: true, disableArrows: false, caps: 'mac', swapped: false }
const CJK = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/

describe('two languages', () => {
  const old = getLang()
  beforeAll(() => setLang('en'))
  afterAll(() => setLang(old))

  it('follows the browser language order and falls back to English', () => {
    const cases: [string[], string][] = [
      [['zh-CN', 'en'], 'zh'], [['en-US', 'zh-CN'], 'en'], [['fr-FR', 'zh-TW', 'en'], 'zh'], [['ja', 'en-GB', 'zh'], 'en'],
      [['ZH-hans'], 'zh'], [['ja', 'fr'], 'en'], [['enm', 'zha'], 'en'], [[], 'en'],
    ]
    for (const [langs, want] of cases) expect(detectLang(langs), langs.join()).toBe(want)
  })
  it('plurals, Chinese "one" and parameters', () => {
    expect(t('Move right {n} characters', { n: 1 })).toBe('Move right 1 character')
    expect(t('Move right {n} characters', { n: 3 })).toBe('Move right 3 characters')
    setLang('zh')
    expect(t('Move right {n} characters', { n: 1 })).toBe('向右移动一个字符')
    expect(t('Move right {n} characters', { n: 3 })).toBe('向右移动 3 个字符')
    setLang('en')
  })
  it('every task title, topic and error message is complete in both languages', () => {
    const r = mulberry32(7)
    for (const { n } of LEVELS) for (const f of focusesOf(n, c)) for (let i = 0; i < 150; i++) {
      const p = generate(n, f, r, c)
      if (!p) continue
      const a = new Attempt(p, c, 0)
      const all = () => [p.title(), p.topic?.() ?? '', a.onShortcut('select-all', 1).error ?? '', a.onUnknown('Ctrl+Q', 1).error!]
      // Code snippets may contain braces; strip them before checking placeholders
      const plain = (s: string) => s.replace(/`[^`]*`/g, '')
      for (const s of all()) { expect(s).not.toMatch(CJK); expect(plain(s)).not.toMatch(/undefined|\{#?\w+\}/) }
      setLang('zh')
      expect(p.title()).toMatch(CJK)
      for (const s of all()) expect(plain(s)).not.toMatch(/undefined|\{#?\w+\}/)
      setLang('en')
    }
  })
})
