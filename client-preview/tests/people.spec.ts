import { expect, test } from '@playwright/test'

const base = '/w/acme'

test('a visitor can find the researcher and open her work profile without an account', async ({
  page,
}) => {
  const remoteRequests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) remoteRequests.push(request.url())
  })
  await page.goto(base + '/team')
  await page.getByRole('textbox', { name: 'Search employees' }).fill('Tania')
  await page.getByRole('link', { name: 'Tania Halim', exact: true }).click()
  await expect(page).toHaveURL(/\/team\/records\/p15$/)
  await expect(page.getByRole('heading', { name: 'Tania Halim', exact: true })).toBeVisible()
  await expect(page.getByText('Research Associate', { exact: true })).toBeVisible()
  await expect(page.getByText('Research · three days', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit profile', exact: true })).toHaveCount(0)
  await expect(page.locator('.employee-profile-tabs button')).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tania Halim', exact: true })).toBeVisible()
  expect(remoteRequests).toEqual([])
})

test('company guides, reporting lines and the published handbook can be explored', async ({
  page,
}) => {
  await page.goto(base + '/company')
  await expect(page.getByRole('heading', { name: 'Acme', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quick guide', exact: true }).click()
  await page.getByText('Which days does the team work from the studio?', { exact: true }).click()
  await expect(page.getByText(/Tuesday and Thursday are our shared studio days/)).toBeVisible()
  await page.getByRole('button', { name: 'Org Chart', exact: true }).click()
  await expect(page.locator('.company-org-card')).toHaveCount(16)
  await page.locator('.company-org-card[data-person="p04"]').click()
  await expect(page.locator('.company-org-card[data-person="p06"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Expand all', exact: true }).click()
  await expect(page.locator('.company-org-card[data-person="p06"]')).toBeVisible()
  await page.getByRole('button', { name: 'Company policy', exact: true }).click()
  await page.getByRole('button', { name: /Studio handbook/ }).click()
  await expect(page).toHaveURL(/\/company\/policies\//)
  await expect(page.getByText(/We are a Jakarta studio of researchers/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Company policy', exact: true }).click()
  await expect(page.getByRole('button', { name: /Research fieldwork guide/ })).toBeVisible()
})
