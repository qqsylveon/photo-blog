import { expect, test } from '@playwright/test'
import { routeFixtureImages } from './helpers/fixture-images'

test('tapping About preserves the visible photo and pinned categories on the first frame', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Uses the fixed mobile navigation')
  await routeFixtureImages(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/gallery')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.evaluate(async () => {
    await document.fonts.ready
    // Simulate enough categories to scroll the rail independently of the page.
    const rail = document.querySelector<HTMLElement>('.category-filter')!
    rail.querySelectorAll('a').forEach(link => { link.style.minWidth = '12rem' })
    window.scrollTo({ top: 590, behavior: 'instant' })
    const router = (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$router
    router.beforeResolve((to: { path: string }) => to.path === '/about'
      ? new Promise<void>(resolve => { (window as any).finishRideCheck = resolve }) : undefined)
  })
  await expect(page.locator('.gallery-category-dock')).toHaveAttribute('data-docked', 'true')
  await page.locator('.category-filter').evaluate(rail => { rail.scrollLeft = 72 })
  const measure = (root: string) => page.locator(root).evaluate(el => {
    const dock = el.querySelector('.gallery-category-dock')!.getBoundingClientRect()
    const rail = el.querySelector('.category-filter')!.scrollLeft
    const image = Array.from(el.querySelectorAll('img')).find(img => {
      const rect = img.getBoundingClientRect()
      return rect.top < innerHeight * .5 && rect.bottom > dock.bottom
    })!
    const rect = image.getBoundingClientRect()
    return { top: rect.top, width: rect.width, dock: dock.top, rail, photo: image.closest('[data-photo-id]')?.getAttribute('data-photo-id') }
  })
  const before = await measure('#main-content')
  expect(before.rail).toBeGreaterThan(0)
  await page.locator('.site-header a[href="/about"]').tap()
  await page.waitForFunction(() => typeof (window as any).finishRideCheck === 'function')
  try {
    const snapshot = await measure('.cycling-source-content')
    expect(snapshot.photo).toEqual(before.photo)
    for (const key of ['dock', 'rail', 'width', 'top'] as const) {
      expect(Math.abs(snapshot[key] - before[key]), key).toBeLessThanOrEqual(1)
    }
  } finally { await page.evaluate(() => (window as any).finishRideCheck()) }
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
})

test('keeps the rider and curved reveal moving without application animation callbacks', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 2560, height: 1440 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '关于我', exact: true }).click()
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'revealing')
  const result = await page.evaluate(async () => {
    const native = requestAnimationFrame, held: FrameRequestCallback[] = []
    window.requestAnimationFrame = callback => { held.push(callback); return -held.length }
    try {
      // Drain an already-queued application callback before measuring independent motion.
      await new Promise<void>(resolve => native(() => native(() => resolve())))
      const rider = document.querySelector('.cycling-rider')!, source = document.querySelector('.cycling-source')!
      const content = document.querySelector('.cycling-source-content')!
      const before = [rider, source, content].map(node => node.getBoundingClientRect().left)
      await new Promise(resolve => setTimeout(resolve, 320))
      const after = [rider, source, content].map(node => node.getBoundingClientRect().left)
      return { before, after, width: innerWidth }
    } finally {
      window.requestAnimationFrame = native
      held.forEach(callback => native(callback))
    }
  })
  expect(result.before[0]! - result.after[0]!).toBeGreaterThan(result.width * .08)
  expect(result.before[1]! - result.after[1]!).toBeGreaterThan(result.width * .08)
  expect(Math.abs(result.before[2]! - result.after[2]!)).toBeLessThanOrEqual(1)
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await expect(page.locator('.cycling-rider')).toHaveCount(0)
})

test('covers the outgoing page while pending and clears a resized viewport', async ({ page, isMobile }) => {
  await routeFixtureImages(page)
  if (!isMobile) await page.setViewportSize({ width: 2560, height: 1440 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/gallery')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.evaluate(() => {
    const router = (document.querySelector('#__nuxt') as any).__vue_app__.config.globalProperties.$router
    router.beforeResolve((to: { path: string }) => to.path === '/about' ? new Promise<void>(resolve => { (window as any).__releaseCyclingResize = resolve }) : undefined)
  })
  const navigation = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '关于我', exact: true }).click()
  try {
    await expect(page.locator('.cycling-source')).toBeVisible()
    await page.waitForFunction(() => typeof (window as any).__releaseCyclingResize === 'function')
    const coverage = await page.locator('.cycling-source').boundingBox()
    expect(coverage!.x).toBeLessThanOrEqual(0)
    expect(coverage!.x + coverage!.width).toBeGreaterThanOrEqual(page.viewportSize()!.width)
  } finally { await page.evaluate(() => (window as any).__releaseCyclingResize?.()) }
  await navigation
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'revealing')
  await page.setViewportSize(isMobile ? { width: 320, height: 640 } : { width: 760, height: 740 })
  await expect.poll(() => page.locator('.cycling-source-content').evaluate(node => Math.abs(node.getBoundingClientRect().left))).toBeLessThanOrEqual(1)
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await expect(page.locator('.cycling-rider')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '关于我', exact: true })).toBeVisible()
})
