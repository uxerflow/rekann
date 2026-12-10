import { test, expect } from '@playwright/test'
test('a fresh visitor enters the populated workspace without server APIs', async ({
  page,
  context,
  request,
}) => {
  const apiCalls: string[] = []
  const external: string[] = []
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.pathname.startsWith('/api/')) apiCalls.push(u.pathname)
    if (u.protocol.startsWith('http') && u.hostname !== '127.0.0.1') external.push(u.hostname)
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Nadia/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Team members.*16/ })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Workspace navigation' })
  for (const name of [
    'Daily report',
    'Timesheet',
    'Salary',
    'Attendance report',
    'Review report',
    'Announcements',
  ])
    await expect(nav.getByRole('button', { name, exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden()
  for (const name of [
    'Team directory',
    'Company',
    'Attendance',
    'Time off',
    'Documents',
    'Rekann AI',
    'Dashboard',
  ]) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(page.getByRole('main')).not.toBeEmpty()
  }
  expect(errors).toEqual([])
  expect(external).toEqual([])
  expect(apiCalls).toEqual([])
  expect(await context.cookies()).toEqual([])
  for (const path of [
    '/api/auth/get-session',
    '/api/app/directory',
    '/sign-in',
    '/onboarding/company',
    '/w/another-workspace/team',
    '/.env',
  ])
    expect((await request.get(path)).status(), path).toBe(404)
})
test('mobile direct link refresh and menu stay within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/w/acme/team')
  await page.reload()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Nadia/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('dashboard pending item opens the matching request', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.attention-row').filter({ hasText: 'Bagas Wiratama' })
  await row.getByRole('link', { name: 'View' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Bagas Wiratama')
})
