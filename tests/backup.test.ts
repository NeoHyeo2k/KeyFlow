import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { beforeAll } from 'vitest'
import { setLang } from '../src/lib/i18n'
import { decodeBackup, encodeBackup } from '../src/lib/backup'
import { defaults, type Data } from '../src/lib/store'

const pack = (x: unknown) => 'KEYFLOW1-' + gzipSync(JSON.stringify(x)).toString('base64url')
const sample = (): Data => {
  const d = defaults()
  d.settings = { ...d.settings, theme: 'light', profile: 'custom', custom: { 'ctrl-f': 'Ctrl+L' }, modMap: { Ctrl: 'Meta', Alt: 'Alt', Meta: 'Ctrl' }, caps: 'win' }
  for (let i = 1; i <= 28; i++) d.days[`2026-02-${String(i).padStart(2, '0')}`] = { ms: i * 60000, done: i, ok: i, err: 1 }
  return { ...d, keys: { 'cmd-d': { ok: 5, err: 2, rt: 4321.5, rtN: 5 } }, mouse: 3, bestStreak: 12, timed: { 60: { done: 20, accuracy: 0.9, avgRt: 800, date: '2026-02-03' } }, levels: { 6: { accuracy: 0.95, avgRt: 700, rounds: 2 } }, freeText: '# 中文 🙂\nprint("a")' }
}

describe('data backup', () => {
  beforeAll(() => setLang('zh'))
  it('round-trips data exactly, tolerating line breaks and spaces', async () => {
    const code = await encodeBackup(sample())
    expect(code).toMatch(/^KEYFLOW1-[\w-]+$/)
    expect(await decodeBackup(code)).toEqual(sample())
    expect(await decodeBackup(' ' + code.replace(/(.{40})/g, '$1\n') + '\n')).toEqual(sample())
    expect(await decodeBackup(await encodeBackup(defaults()))).toEqual(defaults())
  })
  it('rejects codes that are unrelated, truncated, altered or empty', async () => {
    const code = await encodeBackup(sample()), mid = code.length >> 1
    await expect(decodeBackup('')).rejects.toThrow('请先粘贴')
    await expect(decodeBackup('hello')).rejects.toThrow('不是 KeyFlow')
    await expect(decodeBackup(code.slice(0, -10))).rejects.toThrow('损坏')
    await expect(decodeBackup(code.slice(0, mid) + (code[mid] === 'A' ? 'B' : 'A') + code.slice(mid + 1))).rejects.toThrow('损坏')
    await expect(decodeBackup(pack([]))).rejects.toThrow('没有可识别')
    await expect(decodeBackup(pack('x'.repeat(6e6)))).rejects.toThrow('过大')
  })
  it('drops unknown fields and invalid values, keeping bad data out of the app', async () => {
    const d = await decodeBackup(pack({
      settings: { theme: 'x', fontSize: 9999, profile: 'nope', modMap: { Ctrl: 'Alt', Alt: 'Alt', Meta: 'Meta' }, custom: { 'ctrl-f': 'Meta+T', nope: 'Ctrl+Q', 'ctrl-b': 'Ctrl+J', 'ctrl-e': 'X' }, timedLevels: [9, 2], extra: 1 },
      days: { '2026-01-01': { ms: -5, done: 'x', ok: 3, err: 1e999 }, bad: { ms: 1 }, '2026-13-01': {} }, keys: { nope: { ok: 1 }, constructor: { ok: 1 }, 'ctrl-f': { ok: 2 } },
      timed: { 45: {}, 30: { done: 3, accuracy: 7 } }, levels: { 8: {}, 1: null }, mouse: {}, freeText: 5, evil: 1,
    }))
    const base = defaults()
    expect(d).toEqual({ ...base, settings: { ...base.settings, custom: { 'ctrl-b': 'Ctrl+J' }, timedLevels: [2] }, days: { '2026-01-01': { ms: 0, done: 0, ok: 3, err: 0 } }, keys: { 'ctrl-f': { ok: 2, err: 0, rt: 0, rtN: 0 } }, timed: { 30: { done: 3, accuracy: 1, avgRt: 0, date: '' } } })
  })
})
