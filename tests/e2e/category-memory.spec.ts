import { expect, test, type Page } from '@playwright/test'
import type { GalleryPage } from '../../app/types/content'
import { routeFixtureImages } from './helpers/fixture-images'

type Frame = { top: number; count: number; pending: boolean }

async function checkReturn(page: Page, category: string, top: number, count: number, navigate: () => Promise<unknown>) {
  await page.evaluate(category => {
    const frames: Frame[] = []
    Object.assign(window, { categoryFrames: frames })
    const sample = () => {
      if (document.querySelector('#main-content [data-category][aria-current="page"]')?.getAttribute('data-category') === category) {
        frames.push({
          top: scrollY,
          count: document.querySelectorAll('#main-content .gallery-card').length,
          pending: Boolean(document.querySelector('#main-content [data-skeleton="gallery"]'))
        })
      }
      if (frames.length < 5) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  }, category)
  await navigate()
  const frames = () => page.evaluate(() => (window as Window & { categoryFrames: Frame[] }).categoryFrames)
  await expect.poll(async () => (await frames()).length).toBe(5)
  expect(await frames()).toEqual(Array(5).fill({ top, count, pending: false }))
}

test('category switches, history and a page detour restore the first frame without new gallery requests', async ({ page }) => {
  test.setTimeout(60_000)
  const sample: GalleryPage = await (await page.request.get('/api/public/gallery')).json()
  const requests: string[] = []
  await routeFixtureImages(page)
  await page.route('**/api/public/gallery?*', route => {
    const query = new URL(route.request().url()).searchParams
    const category = query.get('category') || 'all'
    const cursor = query.get('cursor')
    requests.push(category + (cursor ? '-more' : ''))
    const items = Array.from({ length: cursor ? 9 : 24 }, (_, i) => ({
      ...sample.items[0]!, id: category + '-' + (cursor ? i + 24 : i)
    }))
    return route.fulfill({ json: { items, categories: sample.categories, nextCursor: cursor ? null : items.at(-1)!.id } })
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const nav = page.getByRole('navigation', { name: '主导航' })
  const enter = () => nav.getByRole('link', { name: '摄影集', exact: true }).click()
  const select = (category: string) => page.locator('[data-category="' + category + '"]').click()
  await enter()
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await page.addStyleTag({ content: 'html { scroll-behavior: smooth !important; }' })
  await page.getByRole('button', { name: '加载更多', exact: true }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(33)
  const allY = await page.locator('[data-photo-id="all-27"]').evaluate(card => {
    window.scrollTo({ top: card.getBoundingClientRect().top + scrollY - 160, behavior: 'instant' })
    return scrollY
  })
  expect(allY).toBeGreaterThan(1500)
  await select('nature')
  await expect(page.locator('[data-photo-id="nature-0"]')).toBeInViewport()
  const natureY = await page.evaluate(() => {
    window.scrollTo({ top: 1185, behavior: 'instant' })
    return scrollY
  })
  expect(natureY).toBe(1185)
  await checkReturn(page, 'all', allY, 33, () => page.locator('[data-category="all"]').evaluate(link => {
    // An in-progress smooth wheel gesture must not take over the restored scroll position.
    link.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -650 }))
    ;(link as HTMLAnchorElement).click()
  }))
  await checkReturn(page, 'nature', natureY, 24, () => page.goBack())
  await checkReturn(page, 'all', allY, 33, () => page.goForward())
  await nav.getByRole('link', { name: '首页', exact: true }).click()
  await expect(page.locator('.gallery-page')).toHaveCount(0)
  await checkReturn(page, 'all', allY, 33, enter)
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await checkReturn(page, 'nature', natureY, 24, () => select('nature'))
  expect(requests).toEqual(['all', 'all-more', 'nature'])
})
