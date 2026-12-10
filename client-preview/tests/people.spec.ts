import { expect, test, type Locator } from '@playwright/test'

const base = '/w/acme'

async function expectPortrait(container: Locator, memberId: string) {
  const photo = container.locator('img.avatar-image')
  await expect(photo).toHaveAttribute('src', '/demo-portraits/' + memberId + '.webp')
  await expect(photo).toHaveAttribute('data-state', 'ready')
  await expect(photo).toBeVisible()
}

test('directory list and grid retain the master layout and named member avatars', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1024 })
  await page.goto(base + '/team')
  const table = page.getByRole('table')
  await expect(table.locator('tbody tr .directory-person')).toHaveCount(15)
  await expect(table.getByText('emma.de.vries@acme.example', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add employee', exact: true })).toBeDisabled()
  await expect(page.locator('.directory-toolbar')).toHaveCSS('height', '56px')
  await expect(table.locator('thead tr')).toHaveCSS('height', '44px')
  await expect(table.locator('tbody tr').first()).toHaveCSS('height', '60px')

  await page.getByRole('textbox', { name: 'Search employees' }).fill('Alice Martin')
  const avatar = table.locator('.directory-person .avatar')
  await expectPortrait(avatar, 'p15')
  await expect(avatar).toHaveCSS('border-radius', '50%')
  await expect(avatar).toHaveCSS('width', '36px')
  await expect(avatar).toHaveCSS('height', '36px')

  await page.getByRole('button', { name: 'Grid View', exact: true }).click()
  const card = page.locator('.directory-card')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveCSS('width', '275px')
  await expect(card).toHaveCSS('min-height', '232px')
  await expect(card).toHaveCSS('border-radius', '18px')
  await expectPortrait(card.locator('.avatar'), 'p15')
  await expect(card.locator('.avatar')).toHaveCSS('width', '56px')
  await expect(card.locator('.avatar')).toHaveCSS('height', '56px')
})

test('a visitor can find the researcher and open her work profile without an account', async ({
  page,
}) => {
  const remoteRequests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) remoteRequests.push(request.url())
  })
  await page.goto(base + '/team')
  await page.getByRole('textbox', { name: 'Search employees' }).fill('Alice')
  await page.getByRole('link', { name: 'Alice Martin', exact: true }).click()
  await expect(page).toHaveURL(/\/team\/records\/p15$/)
  await expect(page.getByRole('heading', { name: 'Alice Martin', exact: true })).toBeVisible()
  await expectPortrait(page.getByRole('button', { name: 'Edit profile photo' }), 'p15')
  await expect(page.getByText('Research Associate', { exact: true })).toBeVisible()
  await expect(page.getByText('Research · three days', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit profile', exact: true })).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: 'Employee information' })
  await expect(nav.getByRole('button', { name: 'Basic information' })).toBeEnabled()
  for (const name of ['Attendance', 'Leaves', 'Documents'])
    await expect(nav.getByRole('button', { name, exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Pin', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Alice Martin', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unpin', exact: true })).toBeEnabled()
  expect(remoteRequests).toEqual([])
})

test('company guides, reporting lines and the published handbook can be explored', async ({
  page,
}) => {
  await page.goto(base + '/company')
  await expect(page.getByRole('heading', { name: 'Acme', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Design Product, brand/ }).click()
  const employee = page.getByRole('link', { name: 'Freja Holm' })
  await employee.click()
  await expect(page.getByRole('heading', { name: 'Freja Holm' })).toBeVisible()
  await page.goto(base + '/company')
  await page.getByRole('button', { name: 'Quick guide', exact: true }).click()
  await page.getByText('Which days does the team work from the studio?', { exact: true }).click()
  await expect(page.getByText(/Tuesday and Thursday are our shared studio days/)).toBeVisible()
  await page.getByRole('button', { name: 'Org Chart', exact: true }).click()
  const employees = page.locator('.company-org-card')
  await expect(employees).toHaveCount(16)
  for (let n = 1; n <= 16; n++) {
    const memberId = 'p' + String(n).padStart(2, '0')
    await expectPortrait(page.locator(`.company-org-card[data-person="${memberId}"]`), memberId)
  }
  await expect(page.locator('button.company-org-card[data-person="p06"]')).toHaveCount(0)
  await page.locator('.company-org-card[data-person="p04"]').click()
  await expect(page.locator('.company-org-card[data-person="p06"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Expand all', exact: true }).click()
  await expect(page.locator('.company-org-card[data-person="p06"]')).toBeVisible()
  await page.getByRole('button', { name: 'Company policy', exact: true }).click()
  await page.getByRole('button', { name: /Studio handbook/ }).click()
  await expect(page).toHaveURL(/\/company\/policies\//)
  await expect(
    page.getByText(/studio of researchers, designers and producers based in Amsterdam/).first(),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Company policy', exact: true }).click()
  await expect(page.getByRole('button', { name: /Research fieldwork guide/ })).toBeVisible()
})
