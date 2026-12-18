import { expect, test } from '@playwright/test'
import { routeFixtureImages } from './helpers/fixture-images'

test.beforeEach(async ({ page }) => { await routeFixtureImages(page) })

test('filmstrip and arrows stay inside the selected category', async ({ page }) => {
  await page.goto('/gallery?category=nature')
  await page.locator('.gallery-card').first().click()
  const strip = page.getByRole('navigation', { name: '照片缩略图' })
  await expect(strip.getByRole('button')).toHaveCount(3, { timeout: 4000 })
  await strip.getByRole('button').last().click()
  await expect(page).toHaveURL(/category=nature&photo=winter-3/)
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/category=nature&photo=winter-1/)
  await strip.getByRole('button').first().focus()
  await page.keyboard.press('Tab')
  const heart = page.getByRole('button', { name: /^点赞，当前/ })
  await expect(heart).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/category=nature&photo=winter-2/)
  await expect(heart).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: '关闭', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(heart).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/gallery\?category=nature$/)
})

test('wheel zoom, double-click and bounded dragging reset on photo changes', async ({ page }) => {
  await page.goto('/gallery?photo=winter-1')
  const photo = page.locator('.photo-lightbox figure img[data-lightbox-photo-id]')
  await expect(photo).toBeVisible()
  await expect.poll(() => photo.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  const original = (await photo.boundingBox())!
  const scale = async () => (await photo.boundingBox())!.height / original.height
  await photo.hover()
  await page.mouse.wheel(0, -100)
  await expect.poll(scale, { timeout: 3000 }).toBeGreaterThan(1.02)
  // Chromium reports wheel deltas in CSS pixels under device emulation.
  const dpr = await page.evaluate(() => devicePixelRatio)
  await page.mouse.wheel(0, -1000 * dpr)
  await expect.poll(scale).toBeCloseTo(2, 2)
  await expect(page.locator('.photo-zoom-status')).toContainText('200%')
  const enlarged = (await photo.boundingBox())!
  const x = original.x + original.width / 2, y = original.y + original.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y - 65, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await photo.boundingBox())!.y).toBeLessThan(enlarged.y - 25)
  await page.mouse.dblclick(x, y)
  await expect.poll(scale).toBeCloseTo(1, 2)
  await page.mouse.dblclick(x, y)
  await expect.poll(scale).toBeCloseTo(1.5, 2)
  await page.mouse.wheel(0, 1000 * dpr)
  await expect.poll(scale).toBeCloseTo(1, 2)
  await page.mouse.dblclick(x, y)
  await page.keyboard.press('ArrowRight')
  await expect(photo).toHaveAttribute('data-lightbox-photo-id', 'winter-2')
  await expect.poll(scale).toBeCloseTo(1, 2)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/gallery$/)
  await expect(page.locator('[data-photo-id="winter-2"]')).toBeFocused()
})

test('opens from a deep gallery position and restores focus and scroll', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('/gallery')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const card = page.locator('[data-photo-id="river-1"]')
  await expect(card).toBeEnabled()
  await card.evaluate(element => element.scrollIntoView({ block: 'center' }))
  await expect(card).toBeInViewport({ ratio: 0.8 })
  // Read the offset before the viewer's synchronous click handler locks the body.
  await card.evaluate(element => element.addEventListener('click', () => {
    element.setAttribute('data-click-scroll', String(window.scrollY))
  }, { once: true, capture: true }))

  const detailResponse = page.waitForResponse(response => response.url().includes('/api/public/photos/river-1'))
  await card.click()
  expect((await detailResponse).status()).toBe(200)
  expect(pageErrors).toEqual([])
  const origin = Number(await card.getAttribute('data-click-scroll'))
  expect(origin).toBeGreaterThan(0)
  await expect(page).toHaveURL(/\?photo=river-1/)
  const dialog = page.getByRole('dialog', { name: '照片详情' })
  await expect(dialog).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')
  expect(Number.parseFloat(await page.locator('body').evaluate(body => body.style.top))).toBeCloseTo(-origin, 0)
  await expect(dialog.getByText('SONY ILCE-7M4')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: '照片详情' })).toBeHidden()
  await expect(card).toBeFocused()
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - origin)).toBeLessThan(2)
})

test('browser back closes the lightbox and missing photos return 404', async ({ page, request }) => {
  await page.goto('/gallery')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.locator('[data-photo-id="winter-1"]').click()
  await expect(page.getByRole('dialog', { name: '照片详情' })).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('dialog', { name: '照片详情' })).toBeHidden()

  const response = await request.get('/api/public/photos/missing-photo')
  expect(response.status()).toBe(404)
})

test('keeps enlarged camera metadata readable without a record-details link', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 2560, height: 1295 })
  await page.goto('/gallery?photo=winter-3')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const dialog = page.getByRole('dialog', { name: '照片详情' })
  await expect(dialog.getByRole('link')).toHaveCount(0)
  const exif = dialog.getByRole('definition').first()
  await exif.scrollIntoViewIfNeeded()
  const typography = await dialog.locator('.exif-panel').evaluate(panel => ({
    label: parseFloat(getComputedStyle(panel.querySelector('dt')!).fontSize),
    value: parseFloat(getComputedStyle(panel.querySelector('dd')!).fontSize)
  }))
  expect(typography.label).toBeGreaterThanOrEqual(15)
  expect(typography.value).toBeGreaterThanOrEqual(18)
  await expect(dialog.getByText('2025-12-16 15:42')).toBeVisible()
})

test('fits portrait and landscape photos inside the viewer on large and resized screens', async ({ page, isMobile }) => {
  await page.route('https://images.unsplash.com/**', route => {
    const landscape = route.request().url().includes('photo-1483347756197-71ef80e95f73')
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${landscape ? 2400 : 1600}" height="${landscape ? 1600 : 2400}"><rect width="100%" height="100%" fill="#67726c"/></svg>`
    })
  })
  const viewports = isMobile
    ? [{ width: 390, height: 844 }, { width: 530, height: 720 }]
    : [{ width: 2560, height: 1295 }, { width: 1280, height: 720 }]
  await page.setViewportSize(viewports[0]!)
  await page.goto('/gallery?photo=winter-3')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const dialog = page.getByRole('dialog', { name: '照片详情' })
  const image = dialog.locator('figure img[data-lightbox-photo-id]')

  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    for (const [photoId, ratio] of [['winter-3', 2 / 3], ['winter-2', 3 / 2]] as const) {
      if (photoId === 'winter-3') {
        if (await image.getAttribute('data-lightbox-photo-id') === 'winter-2') await dialog.getByRole('button', { name: '下一张' }).click()
      } else await dialog.getByRole('button', { name: '上一张' }).click()
      await expect(image).toHaveAttribute('data-lightbox-photo-id', photoId)
      await expect.poll(() => image.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true)
      const bounds = await image.evaluate(el => ({
        image: el.getBoundingClientRect().toJSON(),
        figure: el.closest('figure')!.getBoundingClientRect().toJSON(),
        viewport: { width: window.innerWidth, height: window.innerHeight }
      }))
      expect(bounds.image.height).toBeGreaterThan(0)
      expect(bounds.image.width / bounds.image.height).toBeCloseTo(ratio, 2)
      expect(bounds.image.top).toBeGreaterThanOrEqual(Math.max(0, bounds.figure.top) - 1)
      expect(bounds.image.left).toBeGreaterThanOrEqual(Math.max(0, bounds.figure.left) - 1)
      expect(bounds.image.bottom, `${photoId} must fit the available viewer height`).toBeLessThanOrEqual(Math.min(bounds.viewport.height, bounds.figure.bottom) + 1)
      expect(bounds.image.right).toBeLessThanOrEqual(Math.min(bounds.viewport.width, bounds.figure.right) + 1)
    }
  }
})
