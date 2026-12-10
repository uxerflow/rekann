import { expect, test } from '@playwright/test'

test('dashboard requests and approved absences open the matching calendar records', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-10T08:23:00Z'))
  await page.goto('/')
  const requests = page.locator('.attention-row')
  const away = page.locator('.off-list a')
  await expect(requests).toHaveCount(4)
  await expect(
    page.locator('.dashboard-metric').filter({ hasText: 'Pending approvals' }).locator('strong'),
  ).toHaveText('4')
  await expect(away).toHaveCount(3)
  await expect(
    page.locator('.detail-card').filter({ hasText: 'Who’s off today' }).locator('strong'),
  ).toHaveText('3 employees')
  for (const [name, policy, status] of [
    ['Emilia Kowalska', 'Personal permission', 'Pending'],
    ['Oscar Lindberg', 'Professional development leave', 'Pending'],
    ['Leo Fischer', 'Annual leave', 'Pending'],
    ['Sofia Rossi', 'Annual leave', 'Pending'],
    ['Felix Weber', 'Annual leave', 'Approved'],
    ['Anna Novak', 'Professional development leave', 'Approved'],
    ['Hugo Laurent', 'Personal permission', 'Approved'],
  ]) {
    const row = (status === 'Approved' ? away : requests).filter({ hasText: name })
    await expect(row).toContainText(policy)
    if (policy === 'Personal permission') await expect(row).toContainText('15:00–17:00')
    const link = status === 'Approved' ? row : row.getByRole('link', { name: 'Review' })
    await link.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(name)
    await expect(dialog).toContainText(policy)
    await expect(dialog).toContainText(status)
    await page.goBack()
  }
})

test('the assistant includes hourly permission in the daily leave list', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T08:23:00Z'))
  await page.goto('/w/acme/ai')
  const input = page.getByRole('textbox', { name: 'Message Rekann AI' })
  await input.fill('Who’s off today?')
  await input.press('Enter')
  const report = page.getByRole('region', { name: 'Time off' })
  await report.getByRole('button', { name: 'Table' }).click()
  await expect(report.getByRole('row')).toHaveCount(4) // Header and three records.
  await expect(report.getByRole('row').filter({ hasText: 'Hugo Laurent' })).toContainText(
    '15:00–17:00',
  )
  await expect(report.getByRole('row').filter({ hasText: 'Felix Weber' })).toContainText(
    'Annual leave',
  )
  await expect(report.getByRole('row').filter({ hasText: 'Anna Novak' })).toContainText(
    'Professional development leave',
  )
})
