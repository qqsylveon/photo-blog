import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'

test('accepts 32 MB through the uploader and 40 MB through the API, preserving private previews', async ({ page, browser }) => {
  test.setTimeout(180_000)
  await page.goto('/admin/login')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  await page.getByLabel('用户名', { exact: true }).fill('local-e2e-owner')
  await page.getByLabel('密码', { exact: true }).fill('Only-for-isolated-tests-2026!')
  await page.getByRole('button', { name: /创建账号并进入|^登录$/ }).click()
  await expect(page.getByRole('heading', { name: '照片管理' })).toBeVisible()
  await expect(page.locator('.admin-dropzone')).toContainText('40MB')
  const visitor = await browser.newContext(), ids: string[] = []
  try {
    const jpeg = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#597b83' } }).withExif({ IFD0: { ImageDescription: randomUUID() } }).jpeg().toBuffer()
    const body32 = Buffer.alloc(32 * 1024 * 1024); jpeg.copy(body32)
    const uploaded = page.waitForResponse(response => response.url().endsWith('/api/admin/photos') && response.request().method() === 'POST')
    await page.locator('input[type=file]').setInputFiles({ name: 'large-32mb.jpg', mimeType: 'image/jpeg', buffer: body32 })
    const first = await uploaded
    expect(first.status()).toBe(200)
    await expect(page.locator('.admin-upload-list')).toContainText('完成')
    // Large request bodies can evict Chrome's inspector response cache; verify via a fresh read.
    const photos = await (await page.request.get('/api/admin/photos')).json()
    const photo = photos.find((item: {title:string}) => item.title === 'large-32mb')
    expect(photo).toBeTruthy(); ids.push(photo.id)
    expect((await visitor.request.get(photo.image.src)).status()).toBe(404)
    expect((await page.request.get(photo.image.src)).status()).toBe(200)
    await expect(page.locator('.admin-upload-list')).toContainText('完成')
    const body40 = Buffer.alloc(40 * 1024 * 1024); jpeg.copy(body40)
    const exact = await page.request.post('/api/admin/photos', { data: body40, headers: { 'content-type': 'application/octet-stream', 'x-file-name': 'large-40mb.jpg' }, timeout: 60_000 })
    expect(exact.status()).toBe(200)
    ids.push((await exact.json()).id)
    const oversized = await page.request.post('/api/admin/photos', { data: Buffer.alloc(40 * 1024 * 1024 + 1), headers: { 'content-type': 'application/octet-stream' }, timeout: 60_000 })
    expect(oversized.status()).toBe(413)
    const post = await page.request.post('/api/admin/post-media', { data: body32, headers: { 'content-type': 'application/octet-stream', 'x-file-name': 'large-moment.jpg' }, timeout: 60_000 })
    expect(post.status()).toBe(200)
    const postAsset = await post.json()
    expect((await visitor.request.get(postAsset.image.src)).status()).toBe(404)
    expect((await page.request.get(postAsset.image.src)).headers()['cache-control']).toContain('no-store')
  } finally {
    for (const id of ids) await page.request.delete(`/api/admin/photos/${id}`)
    await visitor.close()
  }
})
