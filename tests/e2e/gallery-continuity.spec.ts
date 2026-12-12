import { expect, test, type Page } from '@playwright/test'
import type { GalleryPage } from '../../app/types/content'
import { routeFixtureImages } from './helpers/fixture-images'

test.setTimeout(60_000)

async function openGallery(page: Page, filteredCount = 3) {
  const sample: GalleryPage = await (await page.request.get('/api/public/gallery')).json()
  const original = sample.items[0]!
  const photos = Array.from({ length: 27 }, (_, index) => ({
    ...original,
    id: `continuity-${index}`,
    image: { ...original.image, width: 1200, height: [800, 1800, 940, 1320, 680][index % 5]! }
  }))
  await routeFixtureImages(page)
  await page.route('**/api/public/gallery?*', async route => {
    const { searchParams } = new URL(route.request().url())
    const cursor = searchParams.get('cursor')
    const filtered = searchParams.has('category')
    await route.fulfill({ json: {
      items: filtered ? photos.slice(0, filteredCount) : cursor ? [photos[23], ...photos.slice(24), photos[24]] : photos.slice(0, 24),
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
  // Reduced motion skips the curtain. Let Nuxt finish its initial route scroll.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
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

async function checkAppend(page: Page, columns: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openGallery(page)
  const positions = () => page.locator('.gallery-card').evaluateAll(cards => cards.map(card => {
    const rect = card.getBoundingClientRect()
    return { id: (card as HTMLElement).dataset.photoId, x: rect.left, top: rect.top + scrollY, bottom: rect.bottom + scrollY }
  }))
  const before = await positions()
  const moreTop = await page.locator('.gallery-more').evaluate(el => el.getBoundingClientRect().top + scrollY)
  expect(moreTop).toBeGreaterThanOrEqual(Math.max(...before.map(photo => photo.bottom)) - 1)
  await page.getByRole('button', { name: '加载更多', exact: true }).click()
  await expect(page.getByRole('button', { name: '加载更多', exact: true })).toHaveCount(0)
  const after = await positions()
  expect(after.slice(0, before.length)).toEqual(before)
  expect(after.slice(before.length).map(photo => photo.id)).toEqual(['continuity-24', 'continuity-25', 'continuity-26'])
  const gap = await page.locator('.gallery-grid').first().evaluate(grid => parseFloat(getComputedStyle(grid).columnGap))
  const ends = new Map<number, number>()
  for (const photo of after) {
    const last = ends.get(photo.x)
    if (last !== undefined) expect(Math.abs(photo.top - last - gap)).toBeLessThan(1)
    ends.set(photo.x, photo.bottom)
  }
  expect(ends.size).toBe(columns)
}

test('load more joins uneven column ends without shifting or repeating photos', async ({ page, isMobile }) => {
  await checkAppend(page, isMobile ? 1 : 3)
})

test('two-column gallery continues across page boundaries', async ({ page, isMobile }) => {
  test.skip(isMobile)
  await page.setViewportSize({ width: 960, height: 650 })
  await checkAppend(page, 2)
})

test('the home invitation and browser history return to the last gallery category', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openGallery(page, 18)
  await page.getByRole('link', { name: '自然', exact: true }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(18)
  await page.evaluate(() => window.scrollTo({ top: 920, behavior: 'instant' }))
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '首页' }).click()
  const invitation = page.locator('.gallery-invitation a')
  await expect(invitation).toHaveAttribute('href', '/gallery?category=nature')
  await invitation.click()
  const checkCategory = async () => {
    await expect(page).toHaveURL(/category=nature/)
    await expect(page.locator('.gallery-card')).toHaveCount(18)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(920)
  }
  await checkCategory()
  await page.goBack()
  await expect(invitation).toBeVisible()
  await page.goForward()
  await checkCategory()
  await page.getByRole('link', { name: '全部', exact: true }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(24)
  await expect(page.locator('.gallery-card').first()).toBeInViewport()
})

test('the filmstrip reaches the next page and Back reveals the last viewed card immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openGallery(page)
  await page.locator('.gallery-card').first().click()
  const rail = page.getByRole('navigation', { name: '照片缩略图' })
  await expect(rail.getByRole('button')).toHaveCount(27, { timeout: 4000 })
  expect(await rail.evaluate(strip => {
    const media = strip.parentElement!.getBoundingClientRect()
    const tray = strip.getBoundingClientRect()
    return tray.left >= media.left && tray.right <= media.right && strip.scrollWidth > strip.clientWidth
  })).toBe(true)
  await rail.getByRole('button').nth(25).click()
  await expect(page).toHaveURL(/photo=continuity-25/)
  await expect(rail.getByRole('button').nth(25)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/photo=continuity-26/)
  await expect(rail.getByRole('button').last()).toBeInViewport()
  await expect(page.locator('.gallery-card')).toHaveCount(27)
  const last = page.locator('[data-photo-id="continuity-26"]')
  await page.evaluate(() => {
    const frames: number[] = []
    Object.assign(window, { finalPhotoOffsets: frames })
    const sample = () => {
      if (!document.querySelector('.photo-lightbox')) frames.push(scrollY)
      if (frames.length < 5) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.goBack()
  await expect(page).toHaveURL(/\/gallery$/)
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ ratio: 0.65 })
  const frames = () => page.evaluate(() => (window as Window & { finalPhotoOffsets: number[] }).finalPhotoOffsets)
  await expect.poll(async () => (await frames()).length).toBe(5)
  const position = await page.evaluate(() => scrollY)
  expect(position).toBeGreaterThan(1000)
  expect(await frames()).toEqual(Array(5).fill(position))
  await page.goForward()
  await expect(rail.getByRole('button').last()).toHaveAttribute('aria-current', 'true')
  await rail.getByRole('button').first().click()
  await page.getByRole('button', { name: '关闭' }).click()
  await expect(page.locator('.gallery-card').first()).toBeFocused()
  await expect(page.locator('.gallery-card').first()).toBeInViewport()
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

test('returning to the gallery and notebook restores the first frame and loaded pages', async ({ page, isMobile }) => {
  const posts = Array.from({ length: 24 }, (_, index) => ({
    id: 'post-' + index, title: '随记 ' + index, body: '一段记录', topic: 'life', viewCount: 0,
    images: [], publishedAt: '2026-01-01T00:00:00Z'
  }))
  let feedRequests = 0
  await page.route('**/api/public/posts', route => {
    feedRequests++
    return route.fulfill({ json: { items: posts, nextCursor: null } })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openGallery(page)
  const nav = page.getByRole('navigation', { name: '主导航' })
  const visit = async (name: string) => {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  }
  const watchReturn = (selector: string) => page.evaluate(selector => {
    const frames: number[] = []
    Object.assign(window, { returnFrames: frames })
    const observe = () => {
      const element = document.querySelector('#main-content ' + selector)
      if (element) frames.push(element.scrollTop || scrollY)
      if (frames.length < 5) requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
  }, selector)
  const checkFrames = async (expected: number) => {
    const frames = () => page.evaluate(() => (window as Window & { returnFrames: number[] }).returnFrames)
    await expect.poll(async () => (await frames()).length).toBe(5)
    for (const y of await frames()) expect(Math.abs(y - expected)).toBeLessThanOrEqual(2)
  }

  await page.getByRole('button', { name: '加载更多', exact: true }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(27)
  const y = await page.locator('[data-photo-id="continuity-25"]').evaluate(element => {
    window.scrollTo({ top: element.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' })
    return scrollY
  })
  expect(y).toBeGreaterThan(1000)
  let reloads = 0
  page.on('request', request => { if (request.url().includes('/api/public/gallery?')) reloads++ })
  await visit('关于我')
  await expect(page.locator('.moment-card')).toHaveCount(posts.length)
  const feedY = await page.locator('.moments-feed__list').evaluate((list, mobile) => {
    const target = mobile ? window : list
    target.scrollTo({ top: 1250, behavior: 'instant' })
    return mobile ? scrollY : list.scrollTop
  }, isMobile)
  expect(feedY).toBeGreaterThan(1000)
  await visit('首页')
  await watchReturn('.gallery-page')
  await visit('摄影集')
  await checkFrames(y)
  expect(await page.evaluate(() => scrollY)).toBe(y)
  await expect(page.locator('.gallery-category-dock')).toHaveAttribute('data-docked', 'true')
  await expect(page.locator('.gallery-card')).toHaveCount(27)
  expect(reloads).toBe(0)
  await watchReturn('.moments-feed__list')
  await visit('关于我')
  await checkFrames(feedY)
  expect(await page.locator('.moments-feed__list').evaluate(list => list.scrollTop || scrollY)).toBe(feedY)
  expect(feedRequests).toBe(1)
})
