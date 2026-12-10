import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('studio documents can be searched, opened, and downloaded as real PDFs', async ({ page }) => {
  await page.goto('/w/acme/documents')
  await page.getByRole('textbox', { name: 'Search documents' }).fill('handover')
  const file = page.getByRole('button', { name: 'Project handover checklist.pdf', exact: true })
  await expect(file).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Your first week at the studio.pdf', exact: true }),
  ).toHaveCount(0)
  await file.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('canvas[aria-label="Page 1 of 1"]')).toBeVisible()
  const downloaded = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download', exact: true }).click()
  const doc = await downloaded
  expect(doc.suggestedFilename()).toBe('Project handover checklist.pdf')
  const bytes = await readFile((await doc.path())!)
  expect(bytes.toString('ascii', 0, 5)).toBe('%PDF-')
  await dialog.getByRole('button', { name: 'Close preview' }).click()
  await expect(dialog).toHaveCount(0)
})

test('preview AI reads studio records locally in Indonesian and opens its source', async ({
  page,
}) => {
  const network: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) network.push(req.url())
  })
  await page.goto('/w/acme/ai')
  const message = page.getByRole('textbox', { name: 'Message Rekann AI' })
  await expect(message).toBeEnabled()
  await message.fill('Berapa karyawan di studio?')
  await message.press('Enter')
  await expect(
    page.getByText('Ada 16 anggota tim di Acme, tersebar di 4 departemen.'),
  ).toBeVisible()
  const report = page.getByRole('region', { name: 'Tim per departemen' })
  await expect(report.getByRole('heading')).toHaveText('Tim per departemen')
  await report.getByRole('button', { name: 'Table' }).click()
  await expect(report.getByRole('row', { name: 'Design 5', exact: true })).toBeVisible()
  await page.locator('.ai-source').click()
  await expect(page).toHaveURL(/\/team$/)
  expect(network).toEqual([])
})

test('the live workspace header opens the assistant against the same local Acme data', async ({
  page,
}) => {
  const network: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) network.push(req.url())
  })
  await page.goto('/w/acme/team')
  const trigger = page.getByRole('button', { name: 'Open Assistant' })
  await trigger.click()
  const drawer = page.locator('#workspace-assistant')
  await expect(drawer).toBeVisible()
  const input = drawer.getByRole('textbox', { name: 'Message Rekann AI' })
  await input.fill('Berapa karyawan di studio?')
  await input.press('Enter')
  await expect(
    drawer.getByText('Ada 16 anggota tim di Acme, tersebar di 4 departemen.'),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).not.toBeVisible()
  await expect(trigger).toBeFocused()
  expect(network).toEqual([])
})

test('Amsterdam attendance and directory answers use the European roster in both languages', async ({
  page,
}) => {
  await page.goto('/w/acme/ai')
  const input = page.getByRole('textbox', { name: 'Message Rekann AI' })
  await input.fill('Tampilkan kehadiran Emma de Vries hari ini')
  await input.press('Enter')
  await expect(
    page.getByText('Ini ringkasan kehadiran hari ini untuk studio Amsterdam.'),
  ).toBeVisible()
  const report = page.getByRole('region', { name: 'Kehadiran studio' })
  await expect(report).toContainText('Europe/Amsterdam')
  await report.getByRole('button', { name: 'Table' }).click()
  await expect(report.getByRole('row').filter({ hasText: 'Emma de Vries' })).toContainText(
    'Studio Operations',
  )
  await input.fill('Who is Felix Weber?')
  await input.press('Enter')
  await expect(page.getByRole('region', { name: 'Team directory' })).toContainText('Felix Weber')
})
