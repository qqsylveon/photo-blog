import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import type { PhotoContext } from '../../app/types/content'

function gate() {
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  return { wait, release }
}

// Use a solid colour per source so we can check the browser's composite, including blank frames.
async function centre(page: Page) {
  const area = (await page.locator('.photo-viewport').boundingBox())!
  const clip = { x: Math.floor(area.x + area.width / 2), y: Math.floor(area.y + area.height / 2), width: 2, height: 2 }
  return [...(await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer()).subarray(0, 3)]
}

async function openViewer(page: Page, withCards = false) {
  const context: PhotoContext = await (await page.request.get('/api/public/photos/winter-1?category=nature')).json()
  const extra = Array.from({ length: 4 }, (_, i) => ({ ...context.photo, id: 'winter-' + (i + 4) }))
  const siblings = [...context.siblings, ...extra].map(photo => ({
    ...photo, image: { ...photo.image, width: 1600, height: 1200,
      src: '/' + photo.id + '-large.svg', srcset: '/' + photo.id + '-small.svg 160w, /' + photo.id + '-large.svg 1600w' }
  }))
  await page.route('**/api/public/photos/winter-1?*', route => route.fulfill({ json: { ...context, photo: siblings[0], siblings } }))
  // Model an off-screen grid card that hasn't loaded. Only the rail has a thumbnail.
  if (!withCards) await page.route('https://images.unsplash.com/**', route => route.fulfill({ status: 404 }))
  await page.goto('/gallery?category=nature&photo=winter-1', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.photo-viewport')).toBeVisible()
  await expect.poll(() => centre(page)).toEqual([180, 60, 40])
}

const svg = (color: string) => ({
  contentType: 'image/svg+xml', headers: { 'Cache-Control': 'no-store' },
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="100%" height="100%" fill="' + color + '"/></svg>'
})

test('retains the displayed photo until the selected thumbnail is available', async ({ page }) => {
  const thumb = gate(), full = gate()
  await page.route('**/winter-*.svg', async route => {
    const url = route.request().url()
    if (url.endsWith('winter-2-small.svg')) { await thumb.wait; return route.fulfill(svg('#408060')) }
    if (url.endsWith('winter-2-large.svg')) { await full.wait; return route.fulfill(svg('#4070c0')) }
    await route.fulfill(svg('#b43c28'))
  })
  try {
    await openViewer(page)
    await page.getByRole('button', { name: '下一张' }).click()
    await expect(page.locator('[data-active-photo-id]')).toHaveAttribute('data-active-photo-id', 'winter-2')
    expect(await centre(page)).toEqual([180, 60, 40])
    thumb.release()
    await expect.poll(() => centre(page)).toEqual([64, 128, 96])
  } finally {
    thumb.release()
    full.release()
  }
})

test('keeps preview pixels in place through HD decode and fits both in the same rounded frame', async ({ page }) => {
  const full = gate()
  await page.route('**/winter-*.svg', async route => {
    if (route.request().url().endsWith('winter-2-large.svg')) { await full.wait; return route.fulfill(svg('#4070c0')) }
    await route.fulfill(svg('#b43c28'))
  })
  await page.route('https://images.unsplash.com/**', route => route.fulfill(svg('#408060')))
  // The network load event can arrive before the browser has decoded the replacement.
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode
    const pause = new Promise<void>(done => window.addEventListener('release-decode', () => done(), { once: true }))
    HTMLImageElement.prototype.decode = async function () {
      if (this.currentSrc.endsWith('winter-2-large.svg')) await pause
      return decode.call(this)
    }
  })
  try {
    await openViewer(page, true)
    await expect(page.locator('[data-photo-id="winter-2"] [data-image-state=ready]')).toHaveCount(1)
    await page.locator('.photo-filmstrip button').nth(1).click()
    await expect.poll(() => centre(page)).toEqual([64, 128, 96])
    const preview = await page.locator('.photo-viewport canvas').boundingBox()
    full.release()
    const image = page.locator('img[data-lightbox-photo-id="winter-2"]')
    await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).complete)).toBe(true)
    expect(await centre(page)).toEqual([64, 128, 96])
    await page.evaluate(() => window.dispatchEvent(new Event('release-decode')))
    await expect.poll(() => centre(page)).toEqual([64, 112, 192])
    await expect(page.locator('.photo-viewport canvas')).toHaveCount(0)
    expect(await image.boundingBox()).toEqual(preview)
    expect(await image.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThan(8)
  } finally { full.release() }
})

test('filmstrip and arrow revisits reuse sharp photos without displaying a thumbnail again', async ({ page }) => {
  const reload = gate()
  const loaded = new Set<string>()
  await page.route('**/winter-*.svg', async route => {
    const url = route.request().url()
    if (url.endsWith('-small.svg')) return route.fulfill(svg('#408060'))
    if (loaded.has(url)) await reload.wait
    loaded.add(url)
    await route.fulfill(svg(url.includes('winter-1') ? '#b43c28' : '#4070c0'))
  })
  try {
    await openViewer(page)
    const items = page.locator('.photo-filmstrip button')
    await items.nth(1).click()
    await expect.poll(() => centre(page)).toEqual([64, 112, 192])
    await items.first().click()
    await expect.poll(() => centre(page), { timeout: 2000 }).toEqual([180, 60, 40])
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => centre(page), { timeout: 2000 }).toEqual([64, 112, 192])
  } finally { reload.release() }
})

test('rapid changes between cached and new photos keep the composite brightness constant', async ({ page }) => {
  // Identical pixels must keep the same brightness even if another click
  // reverses an in-flight blend before the previous transition has ended.
  await page.route('**/winter-*.svg', route => route.fulfill(svg('#b43c28')))
  await openViewer(page)
  for (const id of ['winter-2', 'winter-3']) {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('img[data-lightbox-photo-id="' + id + '"]')).toHaveAttribute('data-ready', 'true')
  }
  await expect.poll(() => centre(page)).toEqual([180, 60, 40])
  const changes = page.evaluate(async () => {
    const buttons = document.querySelectorAll<HTMLButtonElement>('.photo-filmstrip button')
    for (const n of [1, 0, 1, 2, 3, 4, 5, 6, 2, 0, 2, 1]) {
      buttons[n]!.click()
      await new Promise(resolve => setTimeout(resolve, 60))
    }
  })
  const samples = []
  for (let index = 0; index < 6; index++) samples.push(await centre(page))
  await changes
  for (const [r, g, b] of samples) {
    expect(Math.abs(r! - 180) + Math.abs(g! - 60) + Math.abs(b! - 40)).toBeLessThan(10)
  }
  await expect(page.locator('[data-active-photo-id]')).toHaveAttribute('data-active-photo-id', 'winter-2')
  await expect.poll(() => page.locator('.photo-viewport img').count()).toBeLessThanOrEqual(3)
})

test('a failed HD request can be retried over the same preview', async ({ page }) => {
  let failed = false
  await page.route('**/winter-*.svg', route => {
    const url = route.request().url()
    if (url.endsWith('winter-2-small.svg')) return route.fulfill(svg('#408060'))
    if (!url.endsWith('winter-2-large.svg')) return route.fulfill(svg('#b43c28'))
    if (failed) return route.fulfill(svg('#4070c0'))
    failed = true
    return route.fulfill({ status: 503 })
  })
  await openViewer(page)
  await page.keyboard.press('ArrowRight')
  const retry = page.getByRole('button', { name: '重试' })
  await expect(retry).toBeVisible()
  await expect.poll(() => centre(page)).toEqual([64, 128, 96])
  await retry.click()
  await expect.poll(() => centre(page)).toEqual([64, 112, 192])
  await expect(retry).toHaveCount(0)
})

test('a late photo cannot replace a newer selection or inherit the previous zoom', async ({ page }) => {
  const late = gate()
  await page.route('**/winter-*.svg', async route => {
    const url = route.request().url()
    if (url.endsWith('winter-2-large.svg')) { await late.wait; return route.fulfill(svg('#ff0000')) }
    if (url.includes('winter-2')) return route.fulfill(svg('#408060'))
    await route.fulfill(svg(url.includes('winter-1') ? '#b43c28' : '#4070c0'))
  })
  try {
    await openViewer(page)
    await page.keyboard.press('=')
    await expect(page.locator('.photo-zoom-status')).toContainText('110%')
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => centre(page)).toEqual([64, 128, 96])
    await page.locator('.photo-filmstrip button').nth(2).click()
    await expect(page.locator('[data-active-photo-id]')).toHaveAttribute('data-active-photo-id', 'winter-3')
    late.release()
    await expect.poll(() => centre(page)).toEqual([64, 112, 192])
    await expect(page.locator('.photo-zoom-status')).toHaveCount(0)
    await expect(page.locator('.photo-viewport .is-visible img')).toHaveAttribute('data-lightbox-photo-id', 'winter-3')
    expect(await centre(page)).toEqual([64, 112, 192])
  } finally { late.release() }
})
