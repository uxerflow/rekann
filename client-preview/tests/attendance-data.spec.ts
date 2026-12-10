import { expect, test } from '@playwright/test'

test('morning attendance matches individual clock-ins and the scheduled roster', async ({
  page,
}) => {
  // The original preview marked the entire studio late on this Thursday.
  await page.clock.setFixedTime(new Date('2026-12-10T08:23:00Z'))
  await page.goto('/w/acme/attendance')
  await page.getByRole('combobox', { name: /Items per page/ }).click()
  await page.getByRole('option', { name: '30', exact: true }).click()
  const rows = page.locator('.attendance-table tbody tr')
  await expect(rows).toHaveCount(16)
  const records = await rows.evaluateAll((items) =>
    items.map((row) => ({
      clockIn: row.children[1].textContent!.trim(),
      status: row.children[4].textContent!.trim(),
    })),
  )
  const scheduled = records.filter(
    (r) => !['Time off', 'Day off', 'Not required'].includes(r.status),
  )
  const present = scheduled.filter((r) => r.clockIn !== '—')
  // The studio starts at 09:00 with a ten-minute grace period.
  const onTime = present.filter((r) => r.clockIn <= '09:10:00').length
  const late = present.length - onTime
  expect(onTime).toBeGreaterThan(late)
  expect(late).toBeGreaterThan(0)

  await page.goto('/')
  const card = page.locator('.detail-card').filter({ hasText: 'Today’s attendance' })
  await expect(card.locator('.dashboard-legend dd')).toHaveText([String(onTime), String(late), '0'])
  await expect(card.locator('header strong')).toHaveText(
    Math.round((100 * present.length) / scheduled.length) + '%',
  )
  await expect(
    page.locator('.dashboard-metric').filter({ hasText: 'Present today' }).locator('strong'),
  ).toHaveText(String(present.length))
})

test('a missing check-in becomes absent only when the scheduled shift ends', async ({ page }) => {
  const card = page.locator('.detail-card').filter({ hasText: 'Today’s attendance' })
  const legendCount = (label: string) =>
    card
      .locator('.dashboard-legend > div')
      .filter({ has: page.getByText(label, { exact: true }) })
      .locator('dd')
  for (const [hour, status] of [
    ['16:59', 'Not checked in'],
    ['17:00', 'Absent'],
  ]) {
    // Amsterdam is one hour ahead of UTC in December.
    await page.clock.setFixedTime(new Date('2026-12-14T' + hour + ':00Z'))
    await page.goto('/w/acme/attendance')
    const row = page.getByRole('row').filter({ hasText: 'Freja Holm' })
    await expect(row.locator('.attendance-badge')).toHaveText(status)
    await page.goto('/')
    if (status === 'Not checked in') {
      await expect(legendCount('Awaiting check-in')).toHaveText('1')
      await expect(legendCount('Absent')).toHaveText('0')
    } else {
      await expect(legendCount('Awaiting check-in')).toHaveCount(0)
      await expect(legendCount('Absent')).toHaveText('1')
    }
  }
})
