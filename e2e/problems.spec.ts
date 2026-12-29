import { expect, test, type Page } from '@playwright/test'
import type { Harness } from './harness'
declare global { interface Window { harness: Harness } }

const NAMES: Record<string, string> = { Meta: 'Meta', Ctrl: 'Control', Alt: 'Alt', Shift: 'Shift' }
const press = (page: Page, combo: string) => page.keyboard.press(combo.split('+').map(k => NAMES[k] ?? (/^[A-Z]$/.test(k) ? 'Key' + k : k)).join('+'))

for (const profile of ['vscode', 'macos', 'leetcode'] as const)
  test(`${profile}: every task type can be completed in real Monaco with real keys`, async ({ page }) => {
    await page.goto('/e2e/harness.html')
    await page.waitForFunction(() => window.harness)
    const list = await page.evaluate(p => window.harness.setup(p, 8, 2026), profile)
    await page.waitForSelector('.monaco-editor')
    const bad: string[] = []
    for (let i = 0; i < list.length; i++) {
      await page.evaluate(n => window.harness.load(n), i)
      const steps = list[i].steps
      let res = null as ReturnType<Harness['check']> | null
      for (let k = 0; k < steps.length; k++) {
        const s = steps[k]
        if ('ch' in s) await page.keyboard.press(s.ch === ' ' ? 'Space' : s.ch)
        else await press(page, s.combo)
        res = await page.evaluate(([n, m]) => window.harness.check(n, m), [i, k + 1])
        if (!res.same) break
      }
      if (!res!.same || !res!.pass || res!.errors) bad.push(`L${list[i].level} ${list[i].focus} ${list[i].title}\n  actual ${JSON.stringify(res!.real)}\n  expected ${JSON.stringify(res!.sim)} pass=${res!.pass} err=${res!.errors}`)
    }
    console.log(`${profile}: ${list.length} tasks, ${bad.length} failed`)
    expect(bad.length, bad.slice(0, 25).join('\n')).toBe(0)
  })
