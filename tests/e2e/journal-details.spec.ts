import { expect, test } from '@playwright/test'
import { routeFixtureImages } from './helpers/fixture-images'

test('theme ornament crossfades in a fixed space and the footer line opens from the centre', async ({ page, isMobile }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  // App readiness can precede the invitation's 10px entrance animation.
  await expect(page.locator('.home-page')).toHaveAttribute('data-motion-mode', /^(animated|static)$/)
  const line = page.locator('.gallery-invitation__line')
  await expect(line).toHaveCSS('opacity', '1')
  await expect.poll(() => line.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42)).toBe(0)
  const ornament = line.locator('.journal-sky')
  const moon = ornament.locator('.journal-sky__moon')
  const sun = ornament.locator('.journal-sky__sun')
  await expect(sun).toHaveCSS('opacity', '1')
  await expect(moon).toHaveCSS('opacity', '0')
  const before = await ornament.boundingBox()
  await page.getByRole('button', { name: '深色', exact: true }).click()
  await expect(moon).toHaveCSS('opacity', '1')
  await expect(sun).toHaveCSS('opacity', '0')
  expect(await ornament.boundingBox()).toEqual(before)
  const footer = page.locator('.site-footer')
  for (const p of await footer.locator('p').all()) {
    expect(await p.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(15)
  }
  const link = footer.locator('a')
  const scale = () => link.evaluate(el => new DOMMatrix(getComputedStyle(el,'::after').transform).a)
  expect(await scale()).toBe(0)
  if (!isMobile) {
    await link.hover()
    await expect.poll(scale).toBe(1)
  }
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.getByRole('button', { name: '跟随系统', exact: true }).click()
  await expect(sun).toHaveCSS('opacity', '1')
  expect(await moon.evaluate(el => el.getAnimations().length)).toBe(0)
})

test('viewer presents EXIF as readable illustrated details and keeps the close button in reach', async ({ page, isMobile }) => {
  await routeFixtureImages(page)
  await page.setViewportSize(isMobile ? {width: 360, height: 680} : {width: 1140, height: 605})
  await page.goto('/gallery?photo=winter-3')
  const dialog = page.getByRole('dialog', {name:'照片详情'})
  const close = dialog.getByRole('button',{name:'关闭',exact:true})
  await expect(close.locator('svg')).toBeVisible()
  const panel = dialog.locator('.exif-panel')
  const parameters = panel.locator(':is([data-field="focus"], [data-field="aperture"], [data-field="shutter"], [data-field="iso"])')
  await expect(parameters).toHaveCount(4)
  for (const entry of await parameters.all()) await expect(entry).toHaveCSS('border-top-width', '0px')
  await expect(page.locator('.gallery-card__caption').first()).not.toContainText('FUJIFILM')
  await expect(page.locator('.gallery-card__caption').first().locator('[data-photo-likes]')).toContainText('赞')
  expect(await panel.locator('dt svg').count()).toBeGreaterThanOrEqual(1)
  await panel.getByText('2025-12-16 15:42').scrollIntoViewIfNeeded()
  await expect(close).toBeInViewport()
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await close.click()
  await expect(dialog).toHaveCount(0)
})

test('a delayed like updates only its original photo after a filmstrip switch', async ({ page }) => {
  await routeFixtureImages(page)
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/public/photos/winter-1/like', async route => {
    await pending
    await route.fulfill({ json: { liked: true, likeCount: 12 } })
  })
  await page.goto('/gallery?photo=winter-1')
  const heart = page.locator('.photo-like')
  const strip = page.locator('.photo-filmstrip button')
  try {
    await heart.click()
    await expect(heart).toHaveAttribute('aria-busy', 'true')
    await strip.nth(1).click()
    await expect(page.locator('.photo-lightbox')).toHaveAttribute('data-active-photo-id', 'winter-2')
    const previousCount = await heart.textContent()
    release()
    await expect(page.locator('[data-photo-id="winter-1"] [data-photo-likes]')).toHaveText('12 赞')
    await expect(heart).toHaveText(previousCount!)
    await expect(page.locator('.like-merit')).toHaveCount(0)
    await strip.first().click()
    await expect(heart).toHaveText('12 赞')
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
  } finally { release() }
})

test('photo story keeps location, size and categories together with the EXIF', async ({ page, isMobile }) => {
  await routeFixtureImages(page)
  if (!isMobile) await page.setViewportSize({ width: 1900, height: 1260 })
  await page.goto('/gallery?photo=winter-3')
  const details = page.locator('.photo-lightbox__details')
  await expect(details).toContainText('竖幅 · 1600 × 2133')
  await expect(details).toContainText('山路')
  await expect(details).toContainText('自然')
  expect(await details.locator('h2').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeLessThanOrEqual(38)
  expect(await details.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  const current = page.locator('.photo-filmstrip [aria-current=true]')
  expect(await current.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(12)
})

test('the home invitation centres the link text independently of the arrow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const difference = await page.locator('.gallery-invitation .text-link').evaluate(link => {
    const text = document.createTreeWalker(link, NodeFilter.SHOW_TEXT).nextNode()!
    const range = document.createRange()
    range.selectNodeContents(text)
    const rect = range.getBoundingClientRect()
    const bar = link.getBoundingClientRect()
    return Math.abs(rect.left + rect.width / 2 - bar.left - bar.width / 2)
  })
  expect(difference).toBeLessThan(1)
})
