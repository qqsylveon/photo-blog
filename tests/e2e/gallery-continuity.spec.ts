import { expect, test, type Page } from '@playwright/test'
import type { GalleryPage } from '../../app/types/content'
import { routeFixtureImages } from './helpers/fixture-images'

test.setTimeout(60_000)

async function openGallery(page: Page) {
  const sample: GalleryPage = await (await page.request.get('/api/public/gallery')).json()
  const original = sample.items[0]!
  const photos = Array.from({ length: 27 }, (_, index) => ({
    ...original,
    id: `continuity-${index}`,
    image: { ...original.image, width: 1200, height: 900 }
  }))
  await routeFixtureImages(page)
  await page.route('**/api/public/gallery?*', async route => {
    const { searchParams } = new URL(route.request().url())
    const cursor = searchParams.get('cursor')
    const filtered = searchParams.has('category')
    await route.fulfill({ json: {
      items: filtered ? photos.slice(0, 3) : cursor ? [photos[23], ...photos.slice(24), photos[24]] : photos.slice(0, 24),
      categories: sample.categories,
      nextCursor: filtered || cursor ? null : photos[23]!.id
    } })
  })
  await page.route('**/api/public/photos/continuity-*', async route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)
    const index = photos.findIndex(photo => photo.id === id)
    await route.fulfill({ json: { photo: photos[index], siblings: photos, index } })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '摄影集', exact: true }).click()
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await expect(page.locator('.gallery-card')).toHaveCount(24)
}

test('keeps the same category links under the header as the gallery scrolls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openGallery(page)
  const categories = page.getByRole('navigation', { name: '摄影集分类' })
  const initialY = (await categories.boundingBox())!.y
  const headerBottom = await page.locator('.site-header').evaluate(header => header.getBoundingClientRect().bottom)
  expect(initialY).toBeGreaterThan(headerBottom + 100)

  const scrollTo = (top: number) => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), top)
  await scrollTo(100)
  expect(Math.abs((await categories.boundingBox())!.y - (initialY - 100))).toBeLessThanOrEqual(2)
  await scrollTo(1400)
  await expect.poll(async () => (await categories.boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom)
  const dockedY = (await categories.boundingBox())!.y
  expect(dockedY - headerBottom).toBeLessThan(24)
  await scrollTo(1000)
  expect(Math.abs((await categories.boundingBox())!.y - dockedY)).toBeLessThanOrEqual(2)

  const nature = categories.getByRole('link', { name: '自然' })
  await nature.click()
  await expect(page).toHaveURL(/category=nature/)
  await expect(nature).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.gallery-card')).toHaveCount(3)
  await expect(page.locator('.gallery-card').first()).toBeInViewport()

  await scrollTo(0)
  expect(Math.abs((await categories.boundingBox())!.y - initialY)).toBeLessThanOrEqual(2)
  await expect(categories).toHaveCount(1)
})

test('load more adds only new photos below unchanged positions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openGallery(page)
  const positions = () => page.locator('.gallery-card').evaluateAll(cards => cards.map(card => {
    const rect = card.getBoundingClientRect()
    return { id: (card as HTMLElement).dataset.photoId, x: rect.left, top: rect.top + scrollY, bottom: rect.bottom + scrollY }
  }))
  const before = await positions()
  await page.getByRole('button', { name: '加载更多', exact: true }).click()
  await expect(page.getByRole('button', { name: '加载更多', exact: true })).toHaveCount(0)
  const after = await positions()
  expect(after.slice(0, before.length)).toEqual(before)
  expect(after.slice(before.length).map(photo => photo.id)).toEqual(['continuity-24', 'continuity-25', 'continuity-26'])
  expect(Math.min(...after.slice(before.length).map(photo => photo.top))).toBeGreaterThanOrEqual(Math.max(...before.map(photo => photo.bottom)))
})

test('browser Back restores the gallery by its first visible frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openGallery(page)
  await page.addStyleTag({ content: 'html { scroll-behavior: smooth !important; }' })
  await page.getByRole('button', { name: '加载更多', exact: true }).click()
  const before = await page.locator('[data-photo-id="continuity-25"]').evaluate(card => {
    history.scrollRestoration = 'manual'
    window.scrollTo({ top: card.getBoundingClientRect().top + scrollY - 100, behavior: 'instant' })
    card.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -600 }))
    ;(card as HTMLButtonElement).click()
    return scrollY
  })
  expect(before).toBeGreaterThan(1000)
  const dialog = page.getByRole('dialog', { name: '照片详情' })
  await expect(dialog).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/\blenis-stopped\b/)
  await page.evaluate(() => {
    const frames: number[] = []
    Object.assign(window, { galleryReturnFrames: frames })
    const observer = new MutationObserver(() => {
      if (document.querySelector('.photo-lightbox')) return
      observer.disconnect()
      const sample = () => {
        frames.push(scrollY)
        if (frames.length < 8) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    observer.observe(document.body, { childList: true })
  })
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveClass(/\blenis-stopped\b/)
  const frames = () => page.evaluate(() => (window as Window & { galleryReturnFrames?: number[] }).galleryReturnFrames ?? [])
  await expect.poll(async () => (await frames()).length).toBe(8)
  for (const y of await frames()) expect(Math.abs(y - before)).toBeLessThanOrEqual(2)
  await page.goForward()
  await expect(dialog).toHaveAttribute('data-active-photo-id', 'continuity-25')
})
