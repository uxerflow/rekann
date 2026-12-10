import { test, expect } from '@playwright/test'
test('a fresh visitor enters the populated workspace without server APIs', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const apiCalls: string[] = []
  const external: string[] = []
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.pathname.startsWith('/api/')) apiCalls.push(u.pathname)
    if (u.protocol.startsWith('http') && u.origin !== new URL(baseURL!).origin)
      external.push(u.hostname)
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Emma/ })).toBeVisible()
  const metrics = page.locator('.dashboard-metric')
  await expect(metrics.getByRole('heading')).toHaveText([
    'Present today',
    'Pending approvals',
    'Reports missing today',
  ])
  await expect(metrics.locator('img').nth(2)).toHaveAttribute('src', '/dashboard/reports.svg')
  await expect(
    page.locator('.detail-card').filter({ hasText: 'Employees by department' }),
  ).toContainText('16 employees')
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
  await expect(page.getByRole('heading', { name: /Emma/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('dashboard pending item opens the matching request', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.attention-row').filter({ hasText: 'Leo Fischer' })
  await row.getByRole('link', { name: 'Review' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Leo Fischer')
})

test('daily report sample counts only checked-in staff and updates after submissions', async ({
  page,
}) => {
  const metric = page
    .locator('.dashboard-metric')
    .filter({ hasText: 'Reports missing today' })
    .locator('strong')
  // Thursday: one part-time team member is off schedule and one is on approved leave.
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00Z'))
  await page.goto('/')
  await expect(metric).toHaveText('14')
  await page.clock.setFixedTime(new Date('2026-12-10T19:00:00Z'))
  await page.reload()
  await expect(metric).toHaveText('4')
  await page.clock.setFixedTime(new Date('2026-12-12T10:00:00Z'))
  await page.reload()
  await expect(metric).toHaveText('0')
})

for (const [season, date, utcHour] of [
  ['winter', '2026-12-10', '10'],
  ['summer', '2026-07-09', '09'],
]) {
  test(`the first daily report arrives at 11:30 Amsterdam time in ${season}`, async ({ page }) => {
    const missing = page
      .locator('.dashboard-metric')
      .filter({ hasText: 'Reports missing today' })
      .locator('strong')
    // Both dates are Thursdays. The same local submission has a different UTC hour.
    await page.clock.setFixedTime(new Date(`${date}T${utcHour}:29:00Z`))
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Good morning, Emma' })).toBeVisible()
    await expect(page.locator('.detail-card footer')).toContainText('11:29')
    await expect(missing).toHaveText('14')
    await page.clock.setFixedTime(new Date(`${date}T${utcHour}:30:00Z`))
    await page.reload()
    await expect(missing).toHaveText('13')
  })
}
