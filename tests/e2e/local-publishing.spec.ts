import { expect, test } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { createWorkspaceLogin } from './helpers/workspace-login'

const login = createWorkspaceLogin()

test('keeps the photo selection button in place while hovering the upload box', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await login(page)
  const zone = page.locator('.photo-dropzone')
  const action = zone.getByText('选择照片', { exact: true })
  const scene = zone.locator('.upload-scene')
  await page.locator('.admin-header').hover()
  const restingPosition = await action.boundingBox()
  expect(restingPosition).not.toBeNull()
  await zone.hover({ position: { x: 12, y: 12 } })
  await expect.poll(() => scene.evaluate(element => getComputedStyle(element).transform)).not.toBe('none')
  await action.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)))
  expect(await action.boundingBox()).toEqual(restingPosition)
})

test('syncs imported dates and regions without replacing the photo or unrelated edits', async ({ page, request }) => {
  await login(page)
  const api = page.request
  const background = '#' + randomBytes(3).toString('hex')
  const original = await sharp({ create: { width: 73, height: 51, channels: 3, background } }).jpeg().toBuffer()
  const upload = await api.post('/api/admin/photos', { headers: { 'x-file-name': 'photo-without-exif.jpg' }, data: original })
  expect(upload.ok(), await upload.text()).toBe(true)
  const { id } = await upload.json()
  const path = '/api/admin/photos/' + id
  try {
    const saved = await api.patch(path, { data: { status: 'published', capturedOn: '2025-03-01', location: '手动填写的地点' } })
    expect(saved.ok()).toBe(true)
    const before = await saved.json()
    expect(before.exif).toEqual({})
    expect((await request.post(path + '/exif', { data: original })).status()).toBe(401)
    await page.goto('/admin/photos/' + id)
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await page.getByLabel('照片标题', { exact: true }).fill('仍在编辑的标题')
    const phone = await readFile(new URL('../fixtures/phone-exif.heic', import.meta.url))
    await page.getByLabel('从原图导入 EXIF').setInputFiles({ name: 'IMG_4088.HEIC', mimeType: 'image/heic', buffer: phone }, { timeout: 15000 })
    await expect(page.getByRole('status').filter({ hasText: '拍摄信息已更新' })).toBeVisible()
    await expect(page.getByLabel('照片标题', { exact: true })).toHaveValue('仍在编辑的标题')

    const endpoint = '/api/public/photos/' + id
    const { photo } = await (await request.get(endpoint)).json()
    expect(photo).toMatchObject({
      id, capturedOn: '2025-02-28', location: '手动填写的地点',
      exif: { camera: 'Apple iPhone 15 Pro Max', capturedAt: '2025-02-28T18:06:00+08:00', iso: 640 },
      image: { src: before.image.src, width: 73, height: 51 },
    })
    expect(photo.exif).not.toHaveProperty('GPSLatitude')
    await expect(page.locator('input[type=date]')).toHaveValue('2025-02-28')
    expect((await api.post(path + '/exif', { data: original })).status()).toBe(422)
    expect((await (await request.get(endpoint)).json()).photo).toEqual(photo)
    const withGps = await sharp(original).withExif({
      IFD2: { DateTimeOriginal: '2024:11:28 19:20:38' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '30/1 15/1 18/1', GPSLongitudeRef: 'E', GPSLongitude: '120/1 7/1 48/1' }
    }).jpeg().toBuffer()
    await page.getByLabel('从原图导入 EXIF').setInputFiles({ name: 'original.jpg', mimeType: 'image/jpeg', buffer: withGps })
    await expect(page.getByLabel('区县')).toHaveValue('330106')
    await expect(page.locator('input[type=date]')).toHaveValue('2024-11-28')
    await expect(page.getByLabel('照片标题')).toHaveValue('仍在编辑的标题')
    const synced = await (await request.get(endpoint)).json()
    expect(synced.photo).toMatchObject({ capturedOn: '2024-11-28', location: '浙江省 杭州市 西湖区' })
    expect(JSON.stringify(synced)).not.toMatch(/latitude|longitude|30\.255|120\.13/i)
    await page.goto('/gallery?photo=' + id)
    await expect(page.getByRole('dialog', { name: '照片详情' }).getByText('Apple iPhone 15 Pro Max', { exact: true })).toBeVisible()
  } finally {
    await api.delete(path)
  }
})

test('uploads independent photos, edits and publishes them separately, and preserves privacy', async ({ page, request, browser }) => {
  test.setTimeout(120_000)
  expect((await request.get('/api/admin/photos')).status()).toBe(401)
  await login(page)
  const api = page.context().request
  for (const photo of await (await api.get('/api/admin/photos')).json()) await api.delete('/api/admin/photos/' + photo.id)
  await api.put('/api/admin/settings', { data: { galleryOrder: 'newest' } })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await expect(page.getByRole('heading', { name: '照片管理' })).toBeVisible()
  expect((await api.post('/api/admin/photos', { headers: { origin: 'https://other.example' }, data: 'forged' })).status()).toBe(403)
  expect((await api.get('/api/admin/stories')).status()).toBe(404)
  const portrait = await sharp({ create: { width: 80, height: 120, channels: 3, background: '#c39d81' } }).withExif({ IFD2: { DateTimeOriginal: '2026:08:19 12:37:12', OffsetTimeOriginal: '+08:00' } }).jpeg().toBuffer()
  const landscape = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#778d7b' } }).png().toBuffer()
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/admin/photos', async route => { if (route.request().method() === 'POST') await gate; await route.continue() })
  const duplicateUpload = page.waitForResponse(response => response.url().endsWith('/api/admin/photos') && response.status() === 409)
  await page.locator('#batch-photos').setInputFiles([
    { name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: portrait },
    { name: 'renamed-portrait.jpg', mimeType: 'image/jpeg', buffer: portrait },
    { name: 'landscape.png', mimeType: 'image/png', buffer: landscape },
    { name: 'invalid.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') }
  ])
  try {
    await expect(page.locator('#batch-photos')).toBeDisabled()
    await expect(page.getByRole('button', { name: '发布所选' })).toBeDisabled()
    await page.getByRole('link', { name: '动态', exact: true }).click()
    await expect(page).toHaveURL(/\/admin\/posts$/)
    await page.getByRole('link', { name: '照片', exact: true }).click()
    await expect(page.locator('.admin-upload-list')).toContainText('portrait.jpg')
    await expect(page.locator('.admin-upload-list')).toContainText('等待上传')
    await expect(page.locator('#batch-photos')).toBeDisabled()
  } finally {
    release()
  }
  await expect(page.locator('.admin-notices[role=status]')).toContainText('已上传 2 张独立照片')
  await expect(page.locator('.admin-notices[role=status]')).toContainText('已跳过 1 张重复照片')
  const duplicate = await (await duplicateUpload).json()
  expect(duplicate.data).toMatchObject({ duplicate: true, existingPhoto: { title: 'portrait', status: 'draft' } })
  await expect(page.locator('.admin-photo-card img')).toHaveCount(2)
  await expect(page.locator('.admin-photo-failed')).toHaveCount(1)
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /新建记录|发布记录/ })).toHaveCount(0)
  const uploaded = await (await api.get('/api/admin/photos')).json()
  const a = uploaded.find((photo: any) => photo.title === 'portrait'), b = uploaded.find((photo: any) => photo.title === 'landscape')
  await api.patch('/api/admin/photos/' + b.id, { data: { capturedOn: '2020-01-01' } })
  expect(duplicate.data.existingPhoto.id).toBe(a.id)
  expect(uploaded).toHaveLength(3)
  for (const photo of uploaded) expect(photo).not.toHaveProperty('storyId')
  expect((await (await request.get('/api/public/gallery')).json()).items).toHaveLength(0)
  expect((await request.get('/api/public/photos/' + a.id)).status()).toBe(404)
  expect((await request.get(a.image.src)).status()).toBe(404)
  const cardA = () => page.locator('[data-admin-photo-id="' + a.id + '"]')
  const cardB = () => page.locator('[data-admin-photo-id="' + b.id + '"]')
  await cardA().getByRole('button', { name: '编辑', exact: true }).click()
  await expect(page.getByRole('heading', { name: '编辑照片' })).toBeVisible()
  await page.getByLabel('照片标题', { exact: true }).fill('独立照片A')
  await expect(page.getByLabel('替代文本')).toHaveCount(0)
  await expect(page.getByLabel('省级行政区')).toBeVisible()
  await page.getByLabel('省级行政区').selectOption({ label: '浙江省' })
  await page.getByLabel('市级行政区').selectOption({ label: '杭州市' })
  await page.getByLabel('区县').selectOption({ label: '西湖区' })
  await page.getByLabel('具体地址').fill('动物园')
  await page.getByLabel('简短随笔').fill('属于这一张照片的文字')
  await page.getByLabel('照片说明（仅后台）').fill('只给管理员的备注')
  await page.getByLabel('人像', { exact: true }).check()
  await page.getByRole('button', { name: '发布照片', exact: true }).click()
  await expect(page.locator('.admin-notices[role=status]')).toContainText('这张照片已发布')
  await page.reload()
  await expect(page.getByLabel('区县')).toHaveValue('330106')
  await expect(page.getByLabel('具体地址')).toHaveValue('动物园')
  expect((await (await request.get('/api/public/gallery')).json()).items.map((photo: any) => photo.id)).toEqual([a.id])
  expect((await (await api.get('/api/admin/photos/' + b.id)).json()).status).toBe('draft')
  await page.getByRole('link', { name: '← 所有照片' }).click()
  await expect(cardA()).toContainText('独立照片A')
  await expect(cardA()).toContainText('浙江省杭州市西湖区 动物园')
  await expect(cardA().locator('.admin-photo-status')).toHaveAttribute('data-status', 'published')
  await expect(cardB().locator('.admin-photo-status')).toHaveAttribute('data-status', 'draft')
  const badgeColor = async (card: ReturnType<typeof cardA>) => card.locator('.admin-photo-status').evaluate(node => getComputedStyle(node).backgroundColor)
  expect(await badgeColor(cardA())).not.toBe(await badgeColor(cardB()))
  await expect(page.getByRole('button', { name: /^(前移|后移)$/ })).toHaveCount(0)
  await cardB().getByRole('checkbox').check()
  await page.getByLabel('统一分类').selectOption('nature')
  await page.getByRole('button', { name: '应用所选分类' }).click()
  await expect(page.locator('.admin-notices[role=status]')).toContainText('已更新 1 张照片')
  await page.getByRole('button', { name: '发布所选' }).click()
  await expect(cardB()).toContainText('已发布')
  await page.getByRole('button', { name: '发布所选' }).click()
  await expect(page.locator('.admin-notices[role=status]')).toContainText('均已发布，已跳过重复发布')
  expect((await (await request.get('/api/public/gallery?category=nature')).json()).items.map((photo: any) => photo.id)).toEqual([b.id])
  const gallery = await page.context().newPage()
  try {
    await gallery.goto('/gallery')
    await expect(gallery.locator('html')).toHaveAttribute('data-app-ready', 'true')
    const first = gallery.locator('[data-photo-id]').first()
    await expect(first).toHaveAttribute('data-photo-id', a.id)
    await page.getByRole('button', { name: '最早拍摄' }).click()
    await expect(first).toHaveAttribute('data-photo-id', b.id)
    await page.reload()
    await expect(page.getByRole('button', { name: '最早拍摄' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '最近拍摄' }).click()
    await expect(first).toHaveAttribute('data-photo-id', a.id)
  } finally { await gallery.close() }
  await page.getByRole('button', { name: '手动排序' }).click()
  await expect(cardB()).toHaveAttribute('draggable', 'true')
  await cardB().dragTo(cardA())
  await expect(page.locator('[data-admin-photo-id]').first()).toHaveAttribute('data-admin-photo-id', b.id)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await expect(page.locator('[data-admin-photo-id]').first()).toHaveAttribute('data-admin-photo-id', b.id)
  await cardA().focus()
  await expect(cardA()).toBeFocused()
  await cardA().press('ArrowUp')
  await expect(page.locator('[data-admin-photo-id]').first()).toHaveAttribute('data-admin-photo-id', a.id)
  await expect(cardA()).toBeFocused()
  await expect(page.locator('.admin-notices[role=status]')).toContainText('第 1 张')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await expect(page.locator('[data-admin-photo-id]').first()).toHaveAttribute('data-admin-photo-id', a.id)
  await cardA().focus()
  await cardA().press('ArrowDown')
  await expect(page.locator('[data-admin-photo-id]').first()).toHaveAttribute('data-admin-photo-id', b.id)
  await expect(cardA()).toBeFocused()
  const publicPhotos = (await (await request.get('/api/public/gallery')).json()).items
  expect(publicPhotos.map((photo: any) => photo.id)).toEqual([b.id, a.id])
  expect(JSON.stringify(publicPhotos)).not.toMatch(/originalKey|storyId|storySlug|coverPhotoId/)
  expect(publicPhotos[1]).toMatchObject({ note: '属于这一张照片的文字', location: '浙江省杭州市西湖区 动物园', image: { alt: a.image.alt } })
  expect(publicPhotos[1]).not.toHaveProperty('caption')
  expect((await request.get('/media/' + a.id + '/original')).status()).toBe(404)
  await page.locator('#batch-photos').setInputFiles([{ name: 'published-photo-renamed.jpg', mimeType: 'image/jpeg', buffer: portrait }])
  await expect(page.locator('.admin-notices[role=status]')).toContainText('已跳过 1 张重复照片')
  await expect(page.getByRole('link', { name: /查看已有照片：独立照片A/ })).toBeVisible()
  expect(await (await api.get('/api/admin/photos')).json()).toHaveLength(3)
  const visitor = await browser.newContext({ baseURL: 'http://127.0.0.1:3131' }), publicPage = await visitor.newPage()
  try {
    await publicPage.goto('/gallery?photo=' + a.id)
    await expect(publicPage.getByRole('dialog', { name: '照片详情' })).toBeVisible()
    await expect(publicPage.getByText('属于这一张照片的文字', { exact: true })).toBeVisible()
    await expect(publicPage.getByText('只给管理员的备注')).toHaveCount(0)
    await expect(publicPage.getByText('2026-08-19 12:37')).toBeVisible()
    await expect(publicPage.locator('.photo-lightbox__views')).toContainText('1 次查看')
    expect(await (await visitor.request.post('/api/public/photos/' + a.id + '/view')).json()).toEqual({ total: 1, counted: false })
    await publicPage.getByRole('button', { name: '下一张' }).click()
    await expect(publicPage.locator('[data-active-photo-id]')).toHaveAttribute('data-active-photo-id', b.id)
    await publicPage.keyboard.press('Escape')
    await expect(publicPage.getByRole('dialog')).toHaveCount(0)
  } finally { await visitor.close() }
  await page.getByRole('link', { name: '文案设置', exact: true }).click()
  await page.getByText('旧版精选设置（当前首页不展示）', { exact: true }).click()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await page.getByRole('group', { name: '首页精选（最多6张）' }).getByLabel('独立照片A', { exact: true }).check()
  await page.getByRole('button', { name: '保存首页设置' }).click()
  await expect(page.locator('.admin-notices[role=status]')).toContainText('已保存')
  expect((await (await request.get('/api/public/home')).json()).photos.map((photo: any) => photo.id)).toEqual([a.id])
  await page.getByRole('link', { name: '照片', exact: true }).click()
  await expect(page.getByRole('heading', { name: '照片管理' })).toBeVisible()
  await cardA().getByRole('checkbox').check()
  await page.getByRole('button', { name: '撤回所选' }).click()
  await expect(cardA()).toContainText('草稿')
  expect((await request.get('/api/public/photos/' + a.id)).status()).toBe(404)
  expect((await request.get(a.image.src)).status()).toBe(404)
  expect((await (await request.get('/api/public/home')).json()).photos).toEqual([])
  expect((await (await request.get('/api/public/gallery')).json()).items.map((photo: any) => photo.id)).toEqual([b.id])
  await page.reload()
  await expect(cardB()).toContainText('已发布')
  await api.patch('/api/admin/photos/' + b.id, { data: { status: 'draft' } })
  await api.put('/api/admin/settings', { data: { galleryOrder: 'newest' } })
  await page.getByRole('button', { name: '退出', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/login$/)
  expect((await page.request.get('/api/admin/photos')).status()).toBe(401)
})

test('shows batch publication progress through completion with an already published photo', async ({ page }) => {
  await login(page)
  const ids: string[] = []
  try {
    for (const [index, background] of ['#779a85', '#aa9879'].entries()) {
      const data = await sharp({ create: { width: 82 + index, height: 87, channels: 3, background } }).png().toBuffer()
      const result = await page.request.post('/api/admin/photos', {
        headers: { 'content-type': 'application/octet-stream', 'x-file-name': `batch-progress-${index}.png` },
        data,
      })
      expect(result.ok()).toBe(true)
      ids.push((await result.json()).id)
    }
    expect((await page.request.patch('/api/admin/photos/' + ids[0], { data: { status: 'published' } })).ok()).toBe(true)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
    for (const id of ids) await page.locator(`[data-admin-photo-id="${id}"]`).getByRole('checkbox').check()
    let releaseRequest!: () => void
    const gate = new Promise<void>(resolve => { releaseRequest = resolve })
    await page.route('**/api/admin/photos/bulk', async route => { await gate; await route.continue() })
    const sent = page.waitForResponse(response => response.url().endsWith('/api/admin/photos/bulk'))
    const progress = page.getByRole('region', { name: '发布进度' })
    await page.getByRole('button', { name: '发布所选', exact: true }).click()
    try {
      await expect(progress.getByRole('progressbar')).toHaveAttribute('value', '0')
      await expect(progress).toContainText('已处理 0 / 2 张')
      await expect(progress).toContainText('等待发布')
      await expect(page.getByRole('button', { name: '发布所选', exact: true })).toBeDisabled()
    } finally {
      releaseRequest()
      await sent
    }
    const response = await sent
    expect(response.headers()['content-type']).toContain('application/x-ndjson')
    expect(response.headers()['x-accel-buffering']).toBe('no')
    const events = (await response.text()).trim().split('\n').map(line => JSON.parse(line))
    expect(events).toEqual([
      { type: 'skipped', id: ids[0] },
      { type: 'ready', id: ids[1] },
      { type: 'committing' },
      { type: 'done', alreadyPublished: 1 },
    ])
    await expect(progress.getByRole('progressbar')).toHaveAttribute('value', '2')
    await expect(progress).toContainText('已发布 1 张，跳过 1 张')
    await expect(progress.getByRole('listitem').filter({ hasText: 'batch-progress-0' })).toContainText('已发布，已跳过')
    await expect(progress.getByRole('listitem').filter({ hasText: 'batch-progress-1' })).toContainText('已发布')
    await expect(page.locator(`[data-admin-photo-id="${ids[1]}"]`).locator('.admin-photo-status')).toHaveAttribute('data-status', 'published')
  } finally {
    for (const id of ids) await page.request.delete('/api/admin/photos/' + id)
  }
})

test('public navigation uses the iris and cyclist transitions and clears narrow viewports', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.getByRole('link', { name: '摄影集', exact: true }).click()
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-target', 'gallery')
  await expect(page.locator('.aperture-scene')).toBeVisible()
  await expect(page.locator('.camera-scene')).toHaveCount(0)
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('link', { name: '关于我', exact: true }).click()
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-target', 'about')
  await expect(page.locator('.cycling-rider')).toBeAttached()
  await page.setViewportSize({ width: 530, height: 700 })
  await expect(page.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
  await expect(page.locator('.cycling-rider')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '关于我', exact: true })).toBeVisible()
  await expect(page.getByText('EVERY ROAD')).toHaveCount(0)
})
