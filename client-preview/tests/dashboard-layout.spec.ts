import { expect, test } from '@playwright/test'

test('attendance segments match the legend and stay visible as dashboard columns change', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00Z'))
  await page.goto('/')
  const cards = page.locator('.dashboard-bottom > section')
  const attendance = cards.filter({
    has: page.getByRole('heading', { name: 'Today’s attendance' }),
  })
  const chart = attendance.locator('.dashboard-chart')
  for (const width of [320, 390, 768, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await chart.scrollIntoViewIfNeeded()
    await expect(chart).toBeInViewport()
    const values = (await attendance.locator('dd').allTextContents()).map(Number).filter(Boolean)
    const total = values.reduce((sum, value) => sum + value, 0)
    expect(values.length).toBeGreaterThan(1)
    const bounds = (await chart.boundingBox())!
    expect(bounds.width).toBeGreaterThan(120)
    expect(bounds.height).toBe(24)
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
    const segments = await chart.locator('span').evaluateAll((bars) =>
      bars.map((bar) => ({
        width: bar.getBoundingClientRect().width,
        height: bar.getBoundingClientRect().height,
        color: getComputedStyle(bar).backgroundColor,
      })),
    )
    expect(segments).toHaveLength(values.length)
    const coloredWidth = segments.reduce((sum, segment) => sum + segment.width, 0)
    expect(Math.abs(bounds.width - coloredWidth - (values.length - 1) * 2)).toBeLessThan(1)
    for (const [i, segment] of segments.entries()) {
      expect(segment.height).toBe(bounds.height)
      expect(segment.color).not.toBe('rgba(0, 0, 0, 0)')
      expect(Math.abs(segment.width - (coloredWidth * values[i]) / total)).toBeLessThan(1)
    }
    const cardBoxes = await cards.evaluateAll((els) =>
      els.map((el) => ({
        top: el.getBoundingClientRect().top,
        width: el.getBoundingClientRect().width,
      })),
    )
    const expectedColumns = width <= 390 ? 1 : width === 1440 ? 3 : 2
    expect(cardBoxes.filter((b) => Math.abs(b.top - cardBoxes[0].top) < 1)).toHaveLength(
      expectedColumns,
    )
    for (const selector of ['.attention-list', '.off-list']) {
      const slack = await page
        .locator(selector)
        .evaluate(
          (list) =>
            list.parentElement!.getBoundingClientRect().bottom -
            list.getBoundingClientRect().bottom,
        )
      expect(slack).toBeLessThanOrEqual(2)
    }
  }
})

test('a tablet shows awaiting check-ins before work and an explicit empty track on a day off', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  const attendance = page.locator('.detail-card').filter({ hasText: 'Today’s attendance' })
  const bars = attendance.locator('.dashboard-chart > span')
  await page.clock.setFixedTime(new Date('2026-12-10T04:00:00Z'))
  await page.goto('/')
  await expect(attendance.locator('strong')).toHaveText('0%')
  await expect(attendance.locator('dt')).toContainText(['Awaiting check-in'])
  await expect(bars).toHaveCount(1)
  await expect(bars).toHaveCSS('background-color', 'rgb(184, 184, 184)')
  await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'))
  await page.reload()
  await expect(attendance.locator('strong')).toHaveText('—')
  await expect(attendance.getByText('No one is scheduled today.')).toBeVisible()
  await expect(bars).toHaveCount(0)
  const track = attendance.locator('.dashboard-chart')
  await expect(track).toHaveCSS('background-color', 'rgb(229, 229, 229)')
  expect((await track.boundingBox())!.height).toBe(24)
})
