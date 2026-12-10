import { expect, test } from '@playwright/test'

const base = '/w/acme'
test('the attendance detail, working schedule and approved time off agree', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T04:00:00Z')) // Thursday, 11:00 in Jakarta.
  await page.goto(base + '/attendance')
  const employee = page.getByRole('row').filter({ hasText: 'Aditya Ramadhan' })
  await expect(employee).toContainText('Time off')
  await employee.getByRole('button', { name: 'View record' }).click()
  await expect(page.getByRole('heading', { name: 'Aditya Ramadhan' })).toBeVisible()
  await expect(page.getByText('Annual leave', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Correct time' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to attendance' }).click()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search members' }).fill('Tania Halim')
  const history = page.locator('tr').filter({ hasText: 'Tania Halim' })
  // Tania works Monday, Wednesday and Friday. Thursday and Wednesday must differ.
  await expect(history).toHaveCount(7)
  await expect(history.nth(0)).toContainText('Day off')
  await expect(history.nth(1)).toContainText(/Present|Late/)

  await page.goto(base + '/leaves')
  const chip = page.getByRole('button', { name: 'Aditya Ramadhan · Annual leave', exact: true })
  await expect(chip.first()).toBeVisible()
  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(chip).toHaveCount(0)
  await page.getByRole('button', { name: 'Previous week' }).click()
  await chip.first().click()
  await page.getByRole('button', { name: 'View request', exact: true }).click()
  const detail = page.getByRole('dialog')
  await expect(detail).toContainText('Visiting family in Yogyakarta')
  await expect(detail).toContainText('Aditya Ramadhan')
  await expect(detail.getByRole('button', { name: 'Cancel time off' })).toHaveCount(0)
})

test('time off policies and pending requests can be inspected without writes', async ({ page }) => {
  await page.goto(base + '/leaves')
  await page.getByRole('button', { name: 'Policy', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add policy', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: /^Personal permission Personal permission/ }).click()
  await expect(page.getByRole('dialog')).toContainText('24 hours per year')
  await page.getByRole('button', { name: 'Close', exact: true }).last().click()
  await page.getByRole('button', { name: 'Requests', exact: true }).click()
  const row = page.getByRole('row').filter({ hasText: 'Bagas Wiratama' })
  await row.getByRole('button', { name: 'Review', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('After approval')
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
})
