import { expect, test, type Page } from '@playwright/test'
import { createWorkspaceLogin } from './helpers/workspace-login'

const login = createWorkspaceLogin()
test.use({actionTimeout:15000})

test.describe('mobile post pictures', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('shows an uncropped portrait and allows inspecting every attached picture', async ({ page }) => {
    await login(page)
    const images = Array.from({ length: 9 }, (_, index) => ({
      id: 'pic-' + index, image: { src: '/pic-' + index + '.svg', width: 480, height: 720 }
    }))
    await page.route('**/pic-*.svg', route => route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="720"><rect width="480" height="720" fill="#78a990"/></svg>'
    }))
    await page.route('**/api/admin/posts', route => route.fulfill({ json: [1, 9].map(count => ({
      id: 'preview-' + count, title: '配图预览', body: '日常', status: 'published',
      topic: 'life', visibility: 'public', images: images.slice(0, count), viewCount: 0
    })) }))
    await page.getByRole('link', { name: '动态', exact: true }).click()
    const portrait = page.locator('[data-post-id="preview-1"] .post-strip img')
    await expect(portrait).toBeVisible()
    await expect(portrait).toHaveCSS('object-fit', 'contain')
    const grid = page.locator('[data-post-id="preview-9"] .post-strip')
    await expect(grid.locator('img')).toHaveCount(9)
    expect(await grid.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await grid.getByRole('button').last().tap()
    const viewer = page.getByRole('dialog', { name: '动态图片' })
    await expect(viewer.locator('img')).toHaveAttribute('src', '/pic-8.svg')
    await viewer.getByRole('button', { name: '关闭动态图片' }).tap()
    await expect(viewer).toBeHidden()
  })
})

async function openRemovalLibrary(page: Page) {
  await login(page)
  await page.goto('/admin/posts')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  let photos = ['IMG_8700', '落日', '未发布'].map((title, index) => ({
    id: 'remove-' + index, title, status: index === 2 ? 'draft' : 'published', processingStatus: 'ready',
    capturedOn: '2026-12-0' + (9 - index), categorySlugs: [], exif: {},
    image: { src: '/remove-' + index + '.svg', width: 640, height: 480, alt: title }
  }))
  const requests: { ids: string[]; changes: { status: string } }[] = []
  await page.route('**/remove-*.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#eab992"/><circle cx="410" cy="210" r="80" fill="#fff0c4"/><path fill="#598e81" d="M0 330L200 190L640 470V480H0Z"/><path fill="#2a5148" d="M640 250L170 480H640Z"/></svg>'
  }))
  await page.route('**/api/admin/photos', route => route.fulfill({ json: photos }))
  await page.route('**/api/admin/photos/bulk', async route => {
    const request = route.request().postDataJSON()
    requests.push(request)
    photos = photos.filter(photo => !request.ids.includes(photo.id))
    await route.fulfill({ json: {} })
  })
  await page.getByRole('link', { name: '照片', exact: true }).click()
  await expect(page.locator('[data-admin-photo-id]')).toHaveCount(3)
  return requests
}

test.describe('touch photo removal', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('one tap opens a preview even when browser prompts are suppressed', async ({ page }) => {
    await page.addInitScript(() => { window.confirm = () => false })
    const requests = await openRemovalLibrary(page)
    const card = page.locator('[data-admin-photo-id="remove-0"]')
    const remove = card.getByRole('button', { name: '移除' })
    const dialog = page.getByRole('alertdialog', { name: '移除这张照片？' })
    await page.getByLabel('选择照片：落日').check()
    await remove.tap()
    await expect(dialog).toBeVisible({ timeout: 3000 })
    await expect(dialog).toContainText('IMG_8700')
    await expect(dialog).toContainText('原始文件仍会保留')
    await expect(dialog.locator('img')).toHaveAttribute('src', '/remove-0.svg')
    await dialog.getByRole('button', { name: '取消' }).tap()
    await expect(dialog).toBeHidden()
    await expect(card.getByRole('checkbox')).not.toBeChecked()
    await expect(page.getByLabel('选择照片：落日')).toBeChecked()
    expect(requests).toHaveLength(0)
    await remove.tap()
    await dialog.getByRole('button', { name: '确认移除' }).tap()
    await expect(dialog).toBeHidden()
    await expect(card).toHaveCount(0)
    expect(requests).toEqual([{ ids: ['remove-0'], changes: { status: 'deleted' } }])
    await expect(page.getByLabel('选择照片：落日')).toBeChecked()
  })
})

test('batch photo removal confirms only visible selections and supports cancellation and retry', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const requests = await openRemovalLibrary(page)
  await page.getByRole('button', { name: '已发布', exact: true }).click()
  await page.getByLabel('全选可用照片').check()
  const remove = page.getByRole('button', { name: '移除所选' })
  const dialog = page.getByRole('alertdialog', { name: '移除这 2 张照片？' })
  await remove.click()
  await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(remove).toBeFocused()
  await remove.click()
  await expect(dialog.locator('img')).toHaveCount(2)
  await page.mouse.click(10, 10)
  await expect(dialog).toBeHidden()
  expect(requests).toHaveLength(0)
  await remove.click()
  await page.route('**/api/admin/photos/bulk', route => route.fulfill({
    status: 503, json: { statusMessage: '移除失败，请重试' }
  }), { times: 1 })
  const confirm = dialog.getByRole('button', { name: '确认移除' })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toContainText('移除失败')
  await confirm.click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('[data-admin-photo-id]')).toHaveCount(1)
  expect(requests).toEqual([{ ids: ['remove-0', 'remove-1'], changes: { status: 'deleted' } }])
})

test('keeps ready cards across combined filters and opens the viewer while admin and detail requests wait', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1080 })
  await login(page)
  await page.goto('/admin/posts')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const photos = Array.from({ length: 16 }, (_, i) => ({
    id: 'filter-' + i, title: '照片 ' + i, status: i % 2 ? 'draft' : 'published', processingStatus: 'ready',
    capturedOn: '2026-06-' + String(20 - i).padStart(2, '0'),
    categorySlugs: i % 4 < 2 ? ['nature'] : ['portrait'],
    exif: { camera: i % 3 ? 'Apple iPhone 15' : 'Canon Canon EOS R7' },
    location: i < 8 ? '西湖区' : '滨江区',
    // Reserve the blocked derivative for the viewer even on a high-DPI screen.
    image: { src: '/large-' + i + '.svg', srcset: '/tiny-' + i + '.svg 640w, /large-' + i + '.svg 1920w', width: 1920, height: 1200, alt: '照片' }
  }))
  const svg = { contentType: 'image/svg+xml', headers: { 'Cache-Control': 'no-store' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="green"/></svg>' }
  const requests: string[] = []
  let release!: () => void, complete!: () => void
  const thumbnailGate = new Promise<void>(resolve => { release = resolve })
  const viewerGate = new Promise<void>(resolve => { complete = resolve })
  await page.route('**/api/admin/photos', route => route.fulfill({ json: photos }))
  await page.route('**/api/admin/categories', route => route.fulfill({ json: [
    { slug: 'portrait', name: '人像', active: true }, { slug: 'nature', name: '自然', active: true }
  ] }))
  await page.route(/\/(large|tiny)-\d+\.svg$/, async route => {
    requests.push(new URL(route.request().url()).pathname)
    await thumbnailGate
    await route.fulfill(svg)
  })
  await page.getByRole('link', { name: '照片', exact: true }).click()
  const viewer = await context.newPage()
  try {
    await page.bringToFront()
    await expect.poll(() => requests.length).toBe(3)
    expect(requests.every(path => path.includes('/tiny-'))).toBe(true)
    const items = photos.slice(0, 3).map(photo => ({ ...photo, categories: [], viewCount: 0, note: '' }))
    await viewer.setViewportSize({ width: 1280, height: 860 })
    await viewer.emulateMedia({ reducedMotion: 'reduce' })
    await viewer.route('**/api/public/gallery*', route => route.fulfill({ json: { items: items.slice(0, 2), nextCursor: items[1]!.id, categories: [] } }))
    await viewer.route('**/tiny-*.svg', route => route.fulfill(svg))
    await viewer.route('**/large-*.svg', async route => { await viewerGate; await route.fulfill(svg) })
    await viewer.route('**/api/public/photos/filter-0*', async route => {
      await viewerGate
      await route.fulfill({ json: { photo: items[0], siblings: items, index: 0 } })
    })
    await viewer.bringToFront()
    await viewer.goto('/')
    await expect(viewer.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await viewer.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '摄影集' }).click()
    await expect(viewer.locator('.gallery-card [data-image-state=ready]')).toHaveCount(2)
    await viewer.locator('.gallery-card').first().click()
    const dialog = viewer.getByRole('dialog', { name: '照片详情' })
    await expect(dialog).toBeVisible({ timeout: 1500 })
    // A density-corrected srcset can have a different naturalWidth. Confirm
    // the actual grid pixels are visible before the detail response instead.
    expect(await dialog.locator('canvas').evaluate(canvas =>
      [...canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data])).toEqual([0, 128, 0, 255])
    await expect(dialog.locator('figure img')).toHaveAttribute('fetchpriority', 'high')
    await viewer.keyboard.press('ArrowRight')
    await expect(dialog).toHaveAttribute('data-active-photo-id', 'filter-1')
    complete()
    await expect(dialog.locator('.photo-filmstrip button')).toHaveCount(3)
    await expect(dialog.locator('.photo-filmstrip img').last()).toHaveAttribute('src', '/tiny-2.svg')
    await expect(dialog).toHaveAttribute('data-active-photo-id', 'filter-1')
    await expect(dialog.locator('canvas')).toHaveCount(0)
    await viewer.goBack()
    await expect(viewer.locator('[data-photo-id="filter-1"]')).toBeFocused()
    expect(requests).toHaveLength(3)
  } finally {
    complete()
    release()
    await viewer.close()
  }
  await page.bringToFront()
  const first = page.locator('[data-admin-photo-id="filter-0"]')
  await expect(first.locator('[data-image-state]')).toHaveAttribute('data-image-state', 'ready')
  // The next row should already be ready even though content-visibility can
  // skip the image inside its card until we scroll.
  await expect(page.locator('[data-admin-photo-id="filter-14"] .progressive-image')).toHaveAttribute('data-image-state', 'ready')
  const existing = await first.locator('img').elementHandle()
  const statuses = page.getByRole('group', { name: '按发布状态筛选' })
  for (const name of ['已发布', '草稿', '全部']) await statuses.getByRole('button', { name, exact: true }).click()
  expect(await existing!.evaluate(img => img.isConnected && img.parentElement?.dataset.imageState === 'ready')).toBe(true)
  expect(requests.filter(path => path === '/tiny-0.svg')).toHaveLength(1)
  await page.getByLabel('按相机或手机型号筛选').selectOption({ label: 'Canon EOS R7' })
  await page.getByLabel('按拍摄地点筛选').selectOption({ label: '西湖区' })
  await page.getByLabel('按照片分类筛选').selectOption({ label: '自然' })
  await expect(page.locator('.admin-photo-card:visible')).toHaveCount(1)
  await expect(first).toBeVisible()
  await page.getByLabel('全选可用照片').check()
  await expect(page.locator('.library-selection')).toContainText('已选 1 张')
  await statuses.getByRole('button', { name: '草稿' }).click()
  await expect(page.getByText('没有符合条件的照片。')).toBeVisible()
  await expect(page.locator('.library-selection')).toContainText('已选 0 张')
  await page.getByRole('button', { name: '重置筛选' }).click()
  await expect(page.locator('.admin-photo-card:visible')).toHaveCount(16)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('opens on published photos, combines category counts and offers a return to top', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await login(page)
  await page.goto('/admin/posts')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const photos = Array.from({ length: 32 }, (_, i) => ({
    id: 'tag-' + i, title: '街拍' + i, status: i === 31 ? 'draft' : 'published', processingStatus: 'ready',
    capturedOn: '2026-06-03', categorySlugs: [[], ['nature'], ['portrait'], ['nature', 'portrait']][i % 4],
    image: { src: '/normal-' + i + '.svg', srcset: '/small-' + i + '.svg 640w', width: 900, height: 600, alt: '' },
  }))
  await page.route('**/api/admin/photos', route => route.fulfill({ json: photos }))
  await page.route('**/api/admin/categories', route => route.fulfill({ json: [
    { slug: 'nature', name: '自然', active: true }, { slug: 'portrait', name: '人像', active: true }
  ] }))
  await page.route(/\/(small|normal)-\d+\.svg$/, route => route.request().url().endsWith('/small-0.svg')
    ? route.abort('connectionreset')
    : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"/>' }))
  await page.getByRole('link', { name: '照片', exact: true }).click()
  const bar = page.getByRole('group', { name: '按发布状态筛选' })
  await expect(bar.getByRole('button')).toHaveText(['已发布', '草稿', '全部'])
  await expect(bar.getByRole('button', { pressed: true })).toHaveText('已发布')
  const cards = page.locator('.admin-photo-card:visible')
  await expect(cards).toHaveCount(31)
  await expect(page.locator('[data-admin-photo-id="tag-0"] .photo-tag')).toHaveText('未分类')
  await expect(page.locator('[data-admin-photo-id="tag-3"] .photo-tag')).toHaveText(['自然', '人像'])
  const count = page.getByLabel('按分类数量筛选')
  await count.selectOption('0')
  await expect(cards).toHaveCount(8)
  const first = page.locator('[data-admin-photo-id="tag-0"] .progressive-image')
  await first.scrollIntoViewIfNeeded()
  await expect(first).toHaveAttribute('data-image-state', 'ready', { timeout: 10000 })
  await page.getByLabel('全选可用照片').check()
  await count.selectOption('1')
  await expect(page.locator('.library-selection')).toContainText('已选 0 张')
  await expect(cards).toHaveCount(16)
  await page.getByLabel('按照片分类筛选').selectOption('nature')
  await expect(cards).toHaveCount(8)
  await count.selectOption('2')
  await expect(cards).toHaveCount(7)
  await expect(page.getByLabel('保留原分类')).toBeChecked()
  await page.getByRole('button', { name: '重置筛选' }).click()
  await expect(count).toHaveValue('')
  await expect(cards).toHaveCount(32)
  await expect(page.locator('html')).toHaveClass(/lenis/)
  const toolbar = page.getByRole('group', { name: '批量操作' })
  const docked = page.locator('.admin-header .admin-library-controls')
  const inline = page.locator('.admin-main .admin-library-controls')
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(inline).toHaveCount(1)
  if (!isMobile) {
    await page.mouse.move(100, 250)
    await page.mouse.wheel(0, 1000)
    await expect(page.locator('html')).toHaveClass(/lenis-smooth/)
    // The library keeps the gallery's wheel distance but must settle without
    // spending another second nudging the last few pixels into position.
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 1000, intervals: [50] }).toBe(700)
    await expect(page.locator('html')).not.toHaveClass(/lenis-smooth/)
    await page.mouse.wheel(0, 1600)
    await page.waitForFunction(() => scrollY > 770 && document.documentElement.classList.contains('lenis-smooth'))
    const afterDrag = await page.evaluate(async () => {
      window.scrollTo({ top: 310, behavior: 'instant' })
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
      return scrollY
    })
    expect(afterDrag).toBe(310)
  }
  await expect(cards.first()).toHaveCSS('backdrop-filter', 'none')
  expect(await page.evaluate(() => document.querySelector('.admin-photo-library')!.getAnimations({ subtree: true })
    .some(animation => (animation as CSSAnimation).animationName === 'skeleton-sheen'))).toBe(false)
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.evaluate(() => window.scrollTo({ top: 2100, behavior: 'instant' }))
  await expect(isMobile ? inline : docked).toHaveCount(1)
  await expect(toolbar).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height)
  if (isMobile) {
    await expect.poll(() => toolbar.evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(8, 0)
  } else {
    await expect.poll(() => docked.evaluate(el => {
      const header = el.closest('header')!
      const rect = el.getBoundingClientRect()
      return rect.left >= header.querySelector('nav')!.getBoundingClientRect().right &&
        rect.right <= header.querySelector('.theme-selector')!.getBoundingClientRect().left &&
        rect.top >= 0 && rect.bottom <= header.getBoundingClientRect().bottom && el.scrollWidth <= el.clientWidth + 1
    })).toBe(true)
  }
  await page.getByLabel('全选可用照片').check()
  await page.getByLabel('统一分类').selectOption('nature')
  await expect(toolbar.getByRole('button', { name: '应用所选分类' })).toBeEnabled()
  await expect(toolbar.getByRole('button', { name: '移除所选' })).toBeInViewport()
  await page.getByRole('button', { name: '返回顶部' }).click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(inline).toHaveCount(1)
  await expect(inline.getByLabel('统一分类')).toHaveValue('nature')
  await expect(inline.getByLabel('全选可用照片')).toBeChecked()
})

test('drags category rows and persists edits in a single explicit save', async ({ page }) => {
  await login(page)
  const url = '/api/admin/categories'
  const before = await (await page.request.get(url)).json()
  await page.getByRole('link', { name: '分类', exact: true }).click()
  const list = page.locator('.admin-category-list')
  const handles = list.locator('.category-grip')
  await expect(handles).toHaveCount(before.length)
  const save = list.getByRole('button', { name: '保存全部' })
  await expect(save).toBeDisabled()
  const writes: string[] = []
  page.on('request', req => {
    if (req.url().includes(url) && req.method() === 'PUT') writes.push(new URL(req.url()).pathname)
  })
  await list.evaluate(el => el.scrollIntoView({block: 'start'}))
  await handles.first().dragTo(handles.nth(1))
  await expect(list.locator('.row-slug').first()).toHaveText(before[1].slug)
  await list.locator('.row-name input').first().fill('湖边 🌸')
  await expect(page.locator('.category-preview')).toContainText('湖边 🌸')
  expect(writes).toEqual([])
  try {
    await save.click()
    await expect(save).toBeDisabled()
    await expect(list.locator('.is-edited')).toHaveCount(0)
    expect(writes).toEqual([url + '/bulk'])
    await page.getByRole('link', { name: '照片', exact: true }).click()
    await expect(page.getByLabel('统一分类').locator('option').nth(1)).toHaveText('湖边 🌸')
    await page.getByRole('link', { name: '分类', exact: true }).click()
    await expect(list).toBeVisible()
    await page.reload()
    await expect(list.locator('.row-slug').first()).toHaveText(before[1].slug)
    await expect(list.locator('.row-name input').first()).toHaveValue('湖边 🌸')
  } finally {
    expect((await page.request.put(url + '/bulk', { data: before })).ok()).toBe(true)
  }
})

test('filters the displayed capture day, inclusive ranges and missing EXIF without losing ready cards', async ({ page }) => {
  await login(page)
  await page.goto('/admin/posts')
  const image = { src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', width: 600, height: 900, alt: '样片' }
  const photos = ['2026-05-31', '2026-06-01', '2026-06-01', '2026-06-02', '2026-06-03'].map((capturedOn, i) => ({
    id: 'date-' + i, title: '照片' + i, status: i === 2 ? 'draft' : 'published', processingStatus: 'ready',
    capturedOn, image, exif: i === 2 ? { camera: 'Canon', capturedAt: '2026-06-01T00:05:00+08:00' } : {}
  }))
  await page.route('**/api/admin/photos', route => route.fulfill({ json: photos }))
  await page.getByRole('link', { name: '照片', exact: true }).click()
  await page.getByRole('group', { name: '按发布状态筛选' }).getByRole('button', { name: '全部' }).click()
  const visible = page.locator('.admin-photo-card:visible')
  await expect(visible).toHaveCount(5)
  await page.getByLabel('指定拍摄日期').fill('2026-06-01')
  await expect(visible).toHaveCount(2)
  await page.getByLabel('全选可用照片').check()
  await page.getByLabel('按 EXIF 信息筛选').selectOption({ label: '无 EXIF' })
  await expect(visible).toHaveCount(1)
  await expect(visible).toHaveAttribute('data-admin-photo-id', 'date-1')
  await expect(page.locator('.library-selection')).toContainText('已选 0 张')
  await page.getByRole('button', { name: '区间', exact: true }).click()
  await expect(page.getByLabel('开始日期')).toHaveValue('2026-06-01')
  await page.getByLabel('结束日期').fill('2026-06-02')
  await expect(visible).toHaveCount(2)
  expect((await visible.locator('h2').allTextContents()).sort()).toEqual(['照片1', '照片3'])
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.getByLabel('开始日期').fill('2026-06-03')
  await expect(page.getByText('开始日期不能晚于结束日期')).toBeVisible()
  await expect(visible).toHaveCount(0)
  await page.getByRole('button', { name: '重置筛选' }).click()
  await expect(visible).toHaveCount(5)
  await expect(page.getByLabel('指定拍摄日期')).toHaveValue('')
})

test('loads photo counts before showing numbers and selects cards only in the current filter', async ({ page }) => {
  await login(page)
  await page.getByRole('link', { name: '动态', exact: true }).click()
  await expect(page.getByRole('heading', { name: '动态', exact: true })).toBeVisible()
  const image = { src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', width: 600, height: 900, alt: '测试照片' }
  const photos = [
    { id: 'draft-photo', title: '待发布照片', status: 'draft', processingStatus: 'ready', image },
    { id: 'published-photo', title: '公开照片', status: 'published', processingStatus: 'ready', image: { ...image, width: 1200, height: 800 } },
  ]
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/admin/photos', async route => {
    await gate
    await route.fulfill({ json: photos })
  })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.getByRole('link', { name: '照片', exact: true }).click()
  try {
    await expect(page.getByRole('heading', { name: '照片管理' })).toBeVisible()
    await expect(page.locator('.admin-stats strong')).toHaveCount(0)
    await expect(page.locator('.admin-stats [aria-hidden=true]')).toHaveCount(3)
  } finally {
    release()
  }
  await expect(page.locator('.admin-stats strong')).toHaveText(['2', '1', '1'])
  await expect(page.locator('[data-admin-photo-id=draft-photo]')).toContainText('600 × 900 px')
  await expect(page.locator('[data-admin-photo-id=draft-photo]')).toContainText('竖拍')
  await expect(page.locator('[data-admin-photo-id=published-photo]')).toContainText('1200 × 800 px')
  await expect(page.locator('[data-admin-photo-id=published-photo]')).toContainText('横拍')
  const dropzone = page.locator('.admin-dropzone')
  const dataTransfer = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(['photo'], 'test.jpg', { type: 'image/jpeg' }))
    return data
  })
  await dropzone.dispatchEvent('dragenter', { dataTransfer })
  await expect(dropzone.getByText('松手上传照片')).toBeVisible()
  await dropzone.dispatchEvent('dragleave', { dataTransfer })
  await expect(dropzone.getByText('松手上传照片')).toHaveCount(0)
  await dataTransfer.dispose()
  const filters = page.getByRole('group', { name: '按发布状态筛选' })
  await filters.getByRole('button', { name: '草稿', exact: true }).click()
  await expect(filters.getByRole('button', { name: '草稿', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const draft = page.locator('[data-admin-photo-id=draft-photo]')
  await expect(draft).toBeVisible()
  await expect(page.locator('[data-admin-photo-id=published-photo]')).toBeHidden()
  await draft.getByRole('heading').click()
  await expect(draft.getByRole('checkbox')).toBeChecked()
  await draft.getByRole('heading').click()
  await expect(draft.getByRole('checkbox')).not.toBeChecked()
  await draft.getByRole('checkbox').check()
  await filters.getByRole('button', { name: '已发布', exact: true }).click()
  await expect(draft).toBeHidden()
  await expect(page.locator('[data-admin-photo-id=published-photo]')).toBeVisible()
  await expect(page.getByText('已选 0 张', { exact: true })).toBeVisible()
})

test('shows pending admin lists and restores saved editor copy after a delayed fetch',async({page})=>{
  test.setTimeout(90000)
  await login(page)
  const saved=await(await page.request.get('/api/admin/site-content')).json()
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/api/admin/posts',async route=>{await gate;await route.fulfill({json:[]})})
  await page.getByRole('link',{name:'动态',exact:true}).click()
  await expect(page.locator('[data-skeleton="list"]')).toBeVisible()
  await expect(page.locator('[data-empty="note"]')).toHaveCount(0)
  release()
  await expect(page.locator('[data-empty="note"] .empty-illustration')).toBeVisible()
  await expect(page.getByRole('link',{name:'开始写一条',exact:true})).toBeVisible()
  let releaseCopy!:()=>void
  const copyGate=new Promise<void>(resolve=>{releaseCopy=resolve})
  await page.route('**/api/admin/site-content',async route=>{await copyGate;await route.fulfill({json:saved})})
  await page.getByRole('link',{name:'文案设置',exact:true}).click()
  await expect(page.locator('[data-skeleton="form"]')).toBeVisible()
  await expect(page.getByRole('button',{name:'保存网站文案',exact:true})).toHaveCount(0)
  releaseCopy()
  await expect(page.getByLabel('首页引言',{exact:true})).toHaveValue(saved.homeQuote)
  await expect(page.getByLabel('作者名称',{exact:true})).toHaveValue(saved.authorName)
  await expect(page.getByRole('button',{name:'保存网站文案',exact:true})).toBeEnabled()
  await page.unroute('**/api/admin/site-content')
  await page.route('**/api/admin/photos',route=>route.fulfill({status:503,json:{statusMessage:'temporary failure'}}))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-app-ready','true')
  await page.getByRole('link',{name:'照片',exact:true}).click()
  await expect(page.getByRole('button',{name:'重新加载照片档案'})).toBeVisible()
  await expect(page.locator('.admin-empty')).toHaveCount(0)
  await page.unroute('**/api/admin/photos')
  await page.getByRole('button',{name:'重新加载照片档案'}).click()
  await expect(page.locator('[data-empty="error"]')).toHaveCount(0)
})

test('protects stored featured selections while settings are pending or failed',async({page})=>{
  test.setTimeout(90000)
  await login(page)
  let release!:()=>void,fail=true
  const gate=new Promise<void>(resolve=>{release=resolve}),writes:unknown[]=[]
  const saved={featuredPhotoIds:['remembered-photo'],photos:[{id:'remembered-photo',title:'已保存的照片',image:{src:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',width:600,height:900,alt:''}}]}
  await page.route('**/api/admin/settings',async route=>{
    if(route.request().method()==='PUT'){writes.push(route.request().postDataJSON());await route.fulfill({json:{}});return}
    await gate
    await route.fulfill(fail?{status:503,json:{statusMessage:'temporary failure'}}:{json:saved})
  })
  try{
    await page.getByRole('link',{name:'文案设置',exact:true}).click()
    await page.getByText('旧版精选设置（当前首页不展示）',{exact:true}).click()
    const save=page.getByRole('button',{name:'保存首页设置',exact:true})
    await expect(save).toBeDisabled()
    release()
    await expect(page.getByRole('button',{name:'重新加载精选设置',exact:true})).toBeVisible()
    await expect(save).toBeDisabled()
    await page.locator('form.admin-settings').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})))
    expect(writes).toHaveLength(0)
    fail=false
    await page.getByRole('button',{name:'重新加载精选设置',exact:true}).click()
    await expect(page.getByLabel('已保存的照片',{exact:true})).toBeChecked()
    await expect(save).toBeEnabled()
    await save.click()
    await expect.poll(()=>writes).toEqual([{featuredPhotoIds:['remembered-photo']}])
  }finally{release()}
})
