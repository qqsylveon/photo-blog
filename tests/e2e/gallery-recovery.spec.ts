import { expect, test } from '@playwright/test'
import { routeFixtureImages } from './helpers/fixture-images'

test('a visible gallery image recovers after a connection change without reloading', async ({ page }) => {
  let interrupted = true
  await page.route('https://images.unsplash.com/**', route => interrupted
    ? route.abort('connectionreset')
    : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"/>' }))
  await page.goto('/gallery')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const first = page.locator('.gallery-card .progressive-image').first()
  await first.scrollIntoViewIfNeeded()
  await expect(first).toHaveAttribute('data-image-state', 'error')
  interrupted = false
  // Changing proxy mode doesn't necessarily dispatch a browser online event.
  await expect(first).toHaveAttribute('data-image-state', 'ready')
  expect(await first.locator('img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0)
})

test('native scrollbar movement interrupts wheel inertia and the gallery can return to the top', async ({ page, isMobile }) => {
  await routeFixtureImages(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  if (!isMobile) await page.setViewportSize({ width: 1180, height: 620 })
  await page.goto('/gallery')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const top = page.getByRole('button', { name: '返回顶部' })
  await expect(top).toBeHidden()
  if (!isMobile) {
    await page.mouse.move(520, 490)
    await page.mouse.wheel(0, 1700)
    await page.waitForFunction(() => scrollY > 80 && document.documentElement.classList.contains('lenis-smooth'))
    const y = await page.evaluate(async () => {
      // Native scrollbar drags change scrollTop without going through a wheel handler.
      window.scrollTo({ top: 20, behavior: 'instant' })
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
      return scrollY
    })
    expect(y).toBeCloseTo(20, 0)
  }
  await page.evaluate(() => window.scrollTo({ top: 1000, behavior: 'instant' }))
  await top.click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(top).toBeHidden()
})
