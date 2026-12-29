import { expect, test } from '@playwright/test'

const old = { settings: { lang: 'zh', theme: 'light', caps: 'win' }, days: { '2026-05-01': { ms: 60000, done: 42, ok: 42, err: 3 } }, keys: { 'cmd-d': { ok: 9, err: 1, rt: 9000, rtN: 9 } }, freeText: 'x = 1' }

test('backup: export and copy, then restore in a fresh browser', async ({ page, context, browser, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/'); await page.evaluate(d => localStorage.setItem('keyflow:v1', JSON.stringify(d)), old); await page.reload()
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '导出并复制代码' }).click()
  await expect(page.getByText('已复制')).toBeVisible()
  const code = await page.evaluate(() => navigator.clipboard.readText())
  expect(code).toMatch(/^KEYFLOW1-/)
  expect(await page.getByLabel('备份代码', { exact: true }).inputValue()).toBe(code)
  if (process.env.SHOTS) await page.getByRole('button', { name: '导出并复制代码' }).locator('xpath=ancestor::section').screenshot({ path: process.env.SHOTS + '/backup.png' })

  const other = await (await browser.newContext({ baseURL })).newPage()
  await other.goto('/#/settings')
  const input = other.getByLabel('导入备份代码'), go = other.getByRole('button', { name: '导入', exact: true })
  const stored = () => other.evaluate(() => JSON.parse(localStorage.getItem('keyflow:v1') ?? 'null'))
  await other.getByRole('navigation').getByRole('button', { name: '中文' }).click()
  const before = await stored()
  // A corrupt code changes nothing
  await input.fill(code.slice(0, -8)); await go.click()
  await expect(other.getByText('不完整或已损坏')).toBeVisible()
  expect(await stored()).toEqual(before)
  // Cancelling changes nothing either
  await input.fill(code); await go.click()
  await expect(other.getByText('备份中有 1 天、42 题')).toBeVisible()
  if (process.env.SHOTS) await input.locator('xpath=ancestor::section').screenshot({ path: process.env.SHOTS + '/backup-confirm.png' })
  await other.getByRole('button', { name: '取消' }).click()
  expect(await stored()).toEqual(before)
  // Import the records only and keep this device's settings
  await go.click(); await other.getByRole('switch', { name: '同时导入设置' }).click(); await other.getByRole('button', { name: '替换并导入' }).click()
  await expect(other.getByText('导入完成')).toBeVisible()
  expect((await stored()).settings.theme).toBe('dark')
  // Import including settings: applied at once and still there after a reload
  await input.fill(code); await go.click()
  await other.getByRole('switch', { name: '同时导入设置' }).click(); await other.getByRole('button', { name: '替换并导入' }).click()
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'light')
  await other.goto('/#/stats'); await other.reload()
  await expect(other.getByTestId('tiles')).toContainText('42 题')
  expect(await stored()).toMatchObject(old)
})

test('backup: can be copied by hand when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.goto('/#/settings')
  await page.getByRole('navigation').getByRole('button', { name: '中文' }).click()
  await page.getByRole('button', { name: '导出并复制代码' }).click()
  await expect(page.getByText('手动复制')).toBeVisible()
  await expect(page.getByLabel('备份代码', { exact: true })).toHaveValue(/^KEYFLOW1-/)
})

test('backup: finishing an export does not take focus from the import field', async ({ page }) => {
  await page.goto('/#/settings')
  const input = page.getByLabel('Import a backup code')
  await input.waitFor()
  await page.getByRole('button', { name: 'Export and copy code' }).evaluate((b: HTMLElement) => { b.click(); document.getElementById('backup-in')!.focus() })
  await expect(page.getByLabel('Backup code', { exact: true })).toHaveValue(/^KEYFLOW1-/)
  await page.keyboard.type('x')
  await expect(input).toHaveValue('x')
})
