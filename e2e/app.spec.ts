import { expect, test, type Page } from '@playwright/test'

const SHOT = process.env.SHOTS
const shot = (page: Page, n: string) => (SHOT ? page.screenshot({ path: `${SHOT}/${n}.png`, fullPage: true }) : null)
const setup = (page: Page, settings: object = {}, rest: object = {}) =>
  page.addInitScript(([s, r]) => { if (!localStorage.getItem('keyflow:v1')) localStorage.setItem('keyflow:v1', JSON.stringify({ settings: { lang: 'zh', ...s }, ...(r as object) })) }, [settings, rest] as const)
/** Opens the home page and waits for the event listeners (effects run after the first paint) */
async function home(page: Page) {
  await page.goto('/')
  await page.getByRole('heading', { name: '闯关模式' }).waitFor()
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 50))))
}
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('keyflow:v1')!))

/** Follows the on-screen hints until the round is done. The hints come from the real DOM, so this also verifies them */
async function followHint(page: Page) {
  const groups = await page.evaluate(() => {
    const g = document.querySelector('[data-testid=hint] .flex > span')
    if (!g) return null
    const code = g.querySelector('code')
    return code ? { text: code.textContent! } : { keys: [...g.querySelectorAll('kbd')].map(k => k.textContent!) }
  })
  if (!groups) return false
  if (groups.text) await page.keyboard.press(groups.text[0] === ' ' ? 'Space' : groups.text[0])
  else {
    const m: Record<string, string> = { Ctrl: 'Control', Option: 'Alt', Cmd: 'Meta', '←': 'ArrowLeft', '→': 'ArrowRight', '↑': 'ArrowUp', '↓': 'ArrowDown', '\\': 'Backslash', '/': 'Slash' }
    await page.keyboard.press(groups.keys!.map(k => m[k] ?? (/^[A-Z]$/.test(k) ? 'Key' + k : k)).join('+'))
  }
  return true
}
const progress = (page: Page) => page.getByTestId('progress').innerText().catch(() => '')

test('keyboard only: completes a full Guided round and saves stats', async ({ page }) => {
  await setup(page)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  await home(page)
  await shot(page, 'levels')
  await page.keyboard.press('1')
  await expect(page.getByTestId('task')).toBeVisible()
  await page.waitForTimeout(300)
  await shot(page, 'teach')
  for (let i = 0; i < 400 && !(await page.getByTestId('summary').isVisible()); i++) if (!(await followHint(page))) await page.waitForTimeout(60)
  await expect(page.getByTestId('summary')).toContainText('20 题')
  await expect(page.getByTestId('summary')).toContainText('100%')
  await shot(page, 'summary')
  const d = await saved(page)
  expect(Object.values<any>(d.days)[0]).toMatchObject({ done: 20, err: 0 })
  expect(d.levels[1].accuracy).toBe(1)
  expect(errors).toEqual([])
  // Enter on the result page starts the next level
  await page.waitForTimeout(500)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Level 2' })).toBeVisible()
})

for (const n of [3, 5, 6, 7]) test(`completes the first 6 tasks of level ${n} by following hints`, async ({ page }) => {
  await setup(page)
  await home(page)
  await page.keyboard.press(String(n))
  await expect(page.getByTestId('task')).toBeVisible()
  await page.waitForTimeout(300)
  await shot(page, 'level' + n)
  for (let i = 0; i < 900 && !(await progress(page)).startsWith('7 '); i++) if (!(await followHint(page))) await page.waitForTimeout(60)
  expect(await progress(page)).toContain('7 / 20')
  expect((await saved(page)).days[Object.keys((await saved(page)).days)[0]].err).toBe(0)
})

test('wrong keys are blocked, explained and counted, without remounting the editor', async ({ page }) => {
  await setup(page)
  await home(page); await page.keyboard.press('1')
  await expect(page.getByTestId('task')).toBeVisible()
  await page.waitForTimeout(200)
  await page.evaluate(() => { (document.querySelector('.monaco-editor') as any).mark = 1 })
  const task = await page.locator('main').getByTestId('task').innerText(), code = await page.locator('.view-lines').innerText()
  await page.keyboard.press('Meta+ArrowDown')
  await expect(page.getByRole('status')).toContainText('本题需要')
  await shot(page, 'mistake')
  await page.waitForTimeout(500)
  expect(await page.getByTestId('task').innerText()).toBe(task)
  expect(await page.locator('.view-lines').innerText()).toBe(code)
  await page.keyboard.press('x')
  await expect(page.getByRole('status')).toContainText('不需要输入文字')
  expect(await page.evaluate(() => (document.querySelector('.monaco-editor') as any).mark)).toBe(1)
  expect(await progress(page)).toBe('1 / 20')
  expect((await saved(page)).days[Object.keys((await saved(page)).days)[0]].err).toBe(2)
})

test('menu: Esc opens it; R / S / H / Q work', async ({ page }) => {
  await setup(page)
  await home(page); await page.keyboard.press('1')
  await expect(page.getByTestId('task')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await shot(page, 'menu')
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeHidden()
  await page.keyboard.press('Escape'); await page.keyboard.press('s')
  await expect(page.getByTestId('progress')).toHaveText('2 / 20')
  await page.keyboard.press('Escape'); await page.keyboard.press('h')
  await expect(page.getByTestId('hint').locator('kbd')).toHaveCount(0)
  await page.keyboard.press('Escape'); await page.keyboard.press('r')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.keyboard.press('Escape'); await page.keyboard.press('q')
  await expect(page.getByRole('heading', { name: '闯关模式' })).toBeVisible()
})

test('Muscle memory: hints are hidden, then shown after a 3-second pause', async ({ page }) => {
  await setup(page, { mode: 'muscle' })
  await home(page); await page.keyboard.press('2')
  await expect(page.getByTestId('task')).toBeVisible()
  await expect(page.getByTestId('hint').locator('kbd')).toHaveCount(0)
  await page.waitForTimeout(2000)
  await expect(page.getByTestId('hint').locator('kbd')).toHaveCount(0)
  await expect(page.getByTestId('hint').locator('kbd').first()).toBeVisible({ timeout: 2500 })
})

test('no-mouse challenge: a click does not move the cursor and counts as a violation', async ({ page }) => {
  await setup(page, { noMouse: true })
  await home(page); await page.keyboard.press('1')
  await expect(page.getByTestId('task')).toBeVisible(); await page.waitForTimeout(200)
  await page.locator('.view-lines').click({ position: { x: 60, y: 30 } })
  await expect(page.getByRole('status')).toContainText('违规')
  const d = await saved(page)
  expect(d.mouse).toBe(1)
  expect(await progress(page)).toBe('1 / 20')
})

test('Timed: the clock starts on the first key and the result is saved', async ({ page }) => {
  await page.clock.install()
  await setup(page, { timedSecs: 30, timedLevels: [1] })
  await page.goto('/#/timed')
  await shot(page, 'timed')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('task')).toBeVisible(); await page.waitForTimeout(700)
  await expect(page.getByTestId('progress')).toHaveText('30.0 秒')
  // Timed mode shows no hints; press a wrong key once, read the right one from the error message, then answer with it
  const count = () => page.locator('dl > div', { hasText: '已完成' }).locator('dd').innerText()
  for (let i = 0; i < 80 && Number(await count()) < 3; i++) {
    await page.keyboard.press('Control+h')
    const key = /本题需要 Ctrl \+ ([A-Z])/.exec((await page.getByRole('status').allInnerTexts()).join())?.[1]
    if (key) await page.keyboard.press('Control+' + key.toLowerCase())
    else await page.waitForTimeout(60)
    if (i === 0) await shot(page, 'timed-run')
  }
  const left = parseFloat(await page.getByTestId('progress').innerText())
  expect(left).toBeLessThan(30)
  // The clock stops while paused
  await page.keyboard.press('Escape'); await page.clock.runFor(20_000); await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  expect(parseFloat(await page.getByTestId('progress').innerText())).toBeGreaterThan(left - 5)
  await page.clock.runFor(31_000)
  await expect(page.getByTestId('summary')).toBeVisible()
  expect((await saved(page)).timed['30'].done).toBeGreaterThanOrEqual(3)
})

test('Free practice: runs shortcuts, shows what they do and saves the content', async ({ page }) => {
  await setup(page, {}, { freeText: 'a = 1' })
  await page.goto('/#/free')
  await expect(page.locator('.view-lines')).toContainText('a')
  // Holding a key: repeats are shown merged; whole-line commands run only once
  await page.keyboard.down('Control'); for (let i = 0; i < 4; i++) await page.keyboard.down('f'); await page.keyboard.up('f'); await page.keyboard.up('Control')
  await expect(page.getByTestId('freelog')).toContainText('长按 ×3')
  await page.keyboard.press('Control+e'); await page.keyboard.press('Meta+Enter'); await page.keyboard.type('print(a)')
  await expect(page.getByTestId('freelog')).toContainText('输入字符')
  await page.keyboard.press('Meta+Slash')
  await expect(page.getByTestId('freelog')).toContainText('注释或取消注释')
  await page.waitForTimeout(800)
  expect((await saved(page)).freeText).toBe('a = 1\n# print(a)')
  await shot(page, 'free')
  await page.keyboard.press('Escape'); await page.keyboard.press('s')
  await expect(page.getByRole('heading', { name: '统计数据' })).toBeVisible()
})

test('custom keys: recording, conflicts, reserved keys and use in practice', async ({ page }) => {
  await setup(page, { profile: 'custom' })
  await page.goto('/#/settings')
  const btn = page.getByRole('button', { name: '修改“向右移动一个字符”的快捷键' })
  await btn.click(); await page.keyboard.press('Meta+Tab')
  await expect(page.getByText('无法使用：切换应用')).toBeVisible()
  await page.keyboard.press('Control+b')
  await expect(page.getByText('冲突').first()).toBeVisible()
  await btn.click(); await page.keyboard.press('Control+l')
  await expect(page.getByText('冲突')).toHaveCount(0)
  expect((await saved(page)).settings.custom).toEqual({ 'ctrl-f': 'Ctrl+L' })
  await shot(page, 'settings')
  await page.goto('/#/free'); await page.waitForSelector('.view-lines')
  await page.keyboard.press('Control+l')
  await expect(page.getByTestId('freelog')).toContainText('向右移动一个字符')
  await page.keyboard.press('Control+f')
  await expect(page.getByTestId('freelog')).toContainText('没有此快捷键')
})

test('keyboard detection and modifier mapping', async ({ page }) => {
  await setup(page)
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '开始识别' }).click()
  await page.keyboard.press('Alt')
  await expect(page.getByText('识别为 Windows 键帽')).toBeVisible()
  await expect(page.getByText('Win 键就是 Command，Alt 键就是 Option')).toBeVisible()
  if (SHOT) await page.getByRole('heading', { name: '键盘', exact: true }).locator('..').screenshot({ path: SHOT + '/win-caps.png' })
  // Apart from the text explaining the mapping, no Mac key names appear on the page
  expect(await page.locator('main table, main [role=radiogroup], main kbd').allInnerTexts().then(x => x.join().match(/Cmd|Option/g))).toBeNull()
  expect((await saved(page)).settings.caps).toBe('win')
  await page.getByRole('group', { name: 'Ctrl 键的作用' }).getByRole('button', { name: 'Command' }).click()
  expect((await saved(page)).settings.modMap).toEqual({ Ctrl: 'Meta', Alt: 'Alt', Meta: 'Ctrl' })
  await page.goto('/#/free'); await page.waitForSelector('.view-lines')
  await page.keyboard.press('Control+Slash')
  await expect(page.getByTestId('freelog')).toContainText('注释或取消注释')
})

test('stats page and light theme', async ({ page }) => {
  const days: Record<string, object> = {}, now = new Date()
  for (let i = 0; i < 200; i += 1 + (i % 3)) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12); days[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = { ms: (i % 7) * 4e5 + 6e4, done: (i * 13) % 140 + 1, ok: 40, err: i % 9 } }
  const keys = { 'ctrl-f': { ok: 40, err: 2, rt: 36000, rtN: 40 }, 'ctrl-e': { ok: 30, err: 0, rt: 24000, rtN: 30 }, 'cmd-d': { ok: 6, err: 9, rt: 18000, rtN: 6 }, 'opt-left': { ok: 12, err: 5, rt: 24000, rtN: 12 } }
  await setup(page, { theme: 'light' }, { days, keys, mouse: 3, bestStreak: 31 })
  await page.goto('/#/stats')
  await expect(page.getByTestId('tiles')).toContainText('31 题')
  await page.locator('[data-code=KeyD]').hover()
  await expect(page.getByRole('tooltip')).toContainText('选择下一个相同文本')
  await shot(page, 'stats-light')
  await page.getByRole('button', { name: '清除练习记录' }).click(); await page.getByRole('button', { name: '确认清除' }).click()
  expect((await saved(page)).days).toEqual({})
  await page.goto('/#/levels'); await shot(page, 'levels-light')
  await page.keyboard.press('6'); await page.waitForSelector('[data-testid=task]'); await page.waitForTimeout(400); await shot(page, 'l6-light')
})
