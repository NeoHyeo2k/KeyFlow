import { expect, test, type Page } from '@playwright/test'

const SHOT = process.env.SHOTS
/** Collects Chinese in visible text and accessibility attributes on the page, except for the language switch */
const chinese = (page: Page) => page.evaluate(() => {
  const re = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/, out: string[] = []
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n instanceof Text) { if (re.test(n.data) && n.data.trim() !== '中文' && !n.parentElement!.closest('script,style')) out.push(n.data) }
    else for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const v = (n as Element).getAttribute(a); if (v && re.test(v)) out.push(`${a}=${v}`) }
  }
  if (re.test(document.title)) out.push(document.title)
  return out
})
const day = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()

test('English UI: no leftover Chinese and no horizontal overflow on any page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(d => localStorage.setItem('keyflow:v1', JSON.stringify({
    settings: { lang: 'en', profile: 'custom', custom: { 'ctrl-f': 'Ctrl+B' }, caps: 'win', modMap: { Ctrl: 'Meta', Alt: 'Alt', Meta: 'Ctrl' }, noMouse: true, tabOut: true },
    days: { [d]: { ms: 4e6, done: 30, ok: 30, err: 4 } }, keys: { 'cmd-d': { ok: 5, err: 5, rt: 5000, rtN: 5 }, 'pair-open': { ok: 5, err: 1, rt: 5000, rtN: 5 } },
    timed: { 30: { done: 1, accuracy: 1, avgRt: 500, date: d } }, levels: { 1: { accuracy: 0.9, avgRt: 800, rounds: 1 } },
  })), day)
  for (const p of ['levels', 'timed', 'stats', 'settings', 'free']) {
    await page.goto('/#/' + p); await page.reload()
    await page.locator('main h1').waitFor()
    if (p === 'free') { await page.waitForSelector('.view-lines'); await page.keyboard.press('Meta+Slash'); await page.keyboard.type('ab') }
    if (p === 'settings') { await page.getByRole('button', { name: 'Export and copy code' }).click(); await page.getByLabel('Import a backup code').fill('x'); await page.getByRole('button', { name: 'Import', exact: true }).click(); await expect(page.getByText('This is not a KeyFlow backup code')).toBeVisible() }
    if (p === 'stats') { await page.locator('[data-code=KeyD]').hover(); await expect(page.getByRole('tooltip')).toContainText('Average mastery') }
    if (SHOT) await page.screenshot({ path: `${SHOT}/en-${p}.png`, fullPage: true })
    expect(await chinese(page), p).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0)
  }
  expect(await page.locator('html').getAttribute('lang')).toBe('en')
  expect(errors).toEqual([])
})

test('English practice: no leftover Chinese in levels, errors, menu or summary', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('keyflow:v1')) localStorage.setItem('keyflow:v1', JSON.stringify({ settings: { lang: 'en' } })) })
  for (let l = 1; l <= 7; l++) {
    await page.goto('about:blank'); await page.goto('/')
    await page.getByRole('heading', { name: 'Levels' }).waitFor(); await page.waitForTimeout(80)
    await page.keyboard.press(String(l))
    await expect(page.getByTestId('task')).toBeVisible(); await page.waitForTimeout(150)
    await page.keyboard.press('Meta+a'); await page.keyboard.press('Control+q')
    await expect(page.getByRole('status')).toContainText('not a shortcut')
    if (SHOT && l > 5) await page.screenshot({ path: `${SHOT}/en-l${l}.png` })
    expect(await chinese(page)).toEqual([])
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeVisible()
    expect(await chinese(page)).toEqual([])
    await page.keyboard.press('Escape')
  }
  for (let i = 0; i < 20; i++) { await page.keyboard.press('Escape'); await page.keyboard.press('s') }
  await expect(page.getByTestId('summary')).toBeVisible()
  expect(await chinese(page)).toEqual([])
})

test('switching language applies at once during practice, keeps the task and survives a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '中文' }).click()
  await page.getByRole('heading', { name: '闯关模式' }).waitFor(); await page.waitForTimeout(80)
  await page.keyboard.press('1'); await expect(page.getByTestId('task')).toBeVisible(); await page.waitForTimeout(200)
  const code = await page.locator('.view-lines').innerText()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByTestId('task')).toContainText(/^Move/)
  expect(await page.locator('.view-lines').innerText()).toBe(code)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Levels' })).toBeVisible()
  await page.getByRole('button', { name: '中文' }).click()
  await expect(page.getByRole('heading', { name: '闯关模式' })).toBeVisible()
})

for (const [langs, want] of [[['zh-CN', 'en'], 'zh'], [['en-US', 'zh-CN'], 'en'], [['fr-FR', 'zh-TW', 'en'], 'zh'], [['ja-JP', 'fr'], 'en']] as const) {
  test(`first visit with browser languages ${langs.join(', ')}: ${want}; a saved choice wins`, async ({ page }) => {
    await page.addInitScript(l => Object.defineProperty(navigator, 'languages', { get: () => l }), langs)
    const heading = (l: string) => page.getByRole('heading', { name: l === 'zh' ? '闯关模式' : 'Levels' })
    const store = (settings: object) => page.evaluate(s => localStorage.setItem('keyflow:v1', JSON.stringify({ settings: s })), settings)
    await page.goto('/')
    await expect(heading(want)).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', want === 'zh' ? 'zh-CN' : 'en')
    // Old data without a language also follows the browser
    await store({ theme: 'light' }); await page.reload()
    await expect(heading(want)).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const other = want === 'zh' ? 'en' : 'zh'
    await store({ lang: other }); await page.reload()
    await expect(heading(other)).toBeVisible()
  })
}
test.describe('first visit in a Chinese browser', () => {
  test.use({ locale: 'zh-CN' })
  test('shows Chinese', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '闯关模式' })).toBeVisible()
  })
})
