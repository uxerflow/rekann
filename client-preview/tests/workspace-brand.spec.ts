import { test, expect, type Locator } from '@playwright/test'

function identity(scope: Locator) {
  return scope.getByRole('group', { name: 'Current workspace, Acme' })
}

async function expectAcmeLogo(scope: Locator) {
  const logo = scope.locator('img[src="/demo-brand/acme.svg"]')
  await expect(logo).toBeVisible()
  await expect(logo).toHaveAttribute('data-state', 'ready')
  expect(await logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
}

test('Acme is a readable workspace identity on desktop, the AI rail and mobile', async ({
  page,
}) => {
  await page.goto('/w/acme/company')
  const desktop = identity(page.locator('.dash-sidebar'))
  const name = desktop.getByText('Acme', { exact: true })
  await expect(name).toBeVisible()
  await expect(name).toHaveCSS('color', 'rgb(41, 41, 41)')
  await expectAcmeLogo(desktop)
  await expectAcmeLogo(page.locator('.company-details-main'))
  await expect(page.getByRole('combobox', { name: 'Switch workspace' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Rekann AI', exact: true }).click()
  await expect(name).toBeHidden()
  await expectAcmeLogo(desktop)
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect(name).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open menu' }).click()
  const mobile = identity(page.getByRole('dialog', { name: 'Workspace menu' }))
  await expect(mobile.getByText('Acme', { exact: true })).toBeVisible()
  await expectAcmeLogo(mobile)
  await expect(mobile.getByRole('combobox')).toHaveCount(0)
})
