import { expect, test } from '@playwright/test'
import { createWorkspaceLogin } from './helpers/workspace-login'

const login = createWorkspaceLogin()
test('likes persist per browser, can be undone and update an open workspace tab', async ({ page, browser }) => {
  await login(page)
  const result = await page.request.post('/api/admin/posts', { data: {
    title: '两台设备的喜欢', body: '分别点赞，单独取消。', topic: 'life', imageIds: [], status: 'published', visibility: 'public'
  } })
  const { id } = await result.json()
  const front = await page.context().newPage()
  const phone = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, colorScheme: 'dark' })
  const mobile = await phone.newPage()
  const card = `[data-post-id="${id}"]`
  const adminCount = page.locator(card + ' [data-post-likes]')
  const heart = front.locator(card + ' .moment-like')
  const phoneHeart = mobile.locator(card + ' .moment-like')
  const api = '/api/public/posts/' + id
  try {
    await page.goto('/admin/posts')
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await expect(adminCount).toHaveText('0 赞')
    const document = await front.goto('/about')
    expect(document?.headers()['cache-control']).toContain('no-store')
    await expect(front.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await expect(heart).toHaveAttribute('aria-pressed', 'false')
    await heart.press('Enter')
    await expect(front.locator(card + ' .like-merit')).toHaveText('功德+1')
    await expect(adminCount).toHaveText('1 赞')
    const saved = await front.reload()
    expect(saved?.headers()['cache-control']).toContain('private')
    await expect(front.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    await expect(heart).toHaveText('1 赞')
    await mobile.goto('/about')
    await expect(mobile.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await expect(phoneHeart).toHaveAttribute('aria-pressed', 'false')
    await expect(phoneHeart).toHaveText('1 赞')
    await phoneHeart.tap()
    await expect(phoneHeart).toHaveAttribute('aria-busy', 'false')
    await expect(phoneHeart).toHaveText('2 赞')
    // Cancel while the server-rendered workspace is visible but its channel
    // isn't connected. Hydration must reconcile that missed notification.
    let resume!: () => void
    const gate = new Promise<void>(resolve => { resume = resolve })
    await page.route('**/*', async route => {
      if (route.request().resourceType() === 'script') await gate
      await route.continue()
    })
    try {
      await page.reload({ waitUntil: 'commit' })
      await expect(adminCount).toHaveText('2 赞')
      await heart.click()
      await expect(heart).toHaveAttribute('aria-busy', 'false')
      await expect(heart).toHaveAttribute('aria-pressed', 'false')
      await expect(heart).toHaveText('1 赞')
    } finally { resume() }
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await expect(adminCount).toHaveText('1 赞')
    expect(await (await phone.request.get(api)).json()).toMatchObject({ liked: true, likeCount: 1 })
    await phone.clearCookies({ name: 'journal_visitor' })
    await mobile.reload()
    await expect(mobile.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await expect(phoneHeart).toHaveAttribute('aria-pressed', 'false')
    await expect(phoneHeart).toHaveText('1 赞')
    await phoneHeart.tap()
    await expect(phoneHeart).toHaveAttribute('aria-busy', 'false')
    expect(await (await phone.request.get(api)).json()).toMatchObject({ liked: true, likeCount: 2 })
  } finally {
    await phone.close()
    await front.close()
    await page.request.delete('/api/admin/posts/' + id)
  }
})

test('requires a visitor cookie, a boolean intent and a same-origin request for likes', async ({ page, browser }) => {
  await login(page)
  const post = { title: '', body: '点赞校验', topic: 'life', imageIds: [], status: 'published', visibility: 'public' }
  const { id } = await (await page.request.post('/api/admin/posts', { data: post })).json()
  const visitor = await browser.newContext()
  const api = '/api/public/posts/' + id + '/like'
  const like = () => visitor.request.put(api, { data: { liked: true } })
  try {
    expect((await like()).status()).toBe(428)
    expect((await visitor.request.get('/api/admin/post-likes')).status()).toBe(401)
    const list = await visitor.request.get('/api/public/posts')
    expect(list.headers()['cache-control']).toContain('private')
    expect((await visitor.cookies()).find(cookie => cookie.name === 'journal_visitor')?.httpOnly).toBe(true)
    expect((await visitor.request.put(api, { headers: { Origin: 'https://other.invalid' }, data: { liked: true } })).status()).toBe(403)
    for (const data of [{ liked: 'yes' }, { liked: true, likeCount: 9 }, {}]) {
      expect((await visitor.request.put(api, { data })).status()).toBe(400)
    }
    const duplicate = await Promise.all([like(), like(), like()])
    for (const response of duplicate) expect(await response.json()).toEqual({ likeCount: 1, liked: true })
    await page.request.put('/api/admin/posts/' + id, { data: { ...post, visibility: 'private' } })
    expect((await like()).status()).toBe(404)
  } finally {
    await visitor.close()
    await page.request.delete('/api/admin/posts/' + id)
  }
})

test('does not overwrite stored copy after loading fails and allows a safe retry', async ({ page }) => {
  await login(page)
  const original = await (await page.request.get('/api/admin/site-content')).json()
  await page.request.put('/api/admin/site-content', { data: { homeQuote: '这段文字必须保留' } })
  let blocked = true
  await page.route('**/api/admin/site-content', route => route.request().method() === 'GET' && blocked ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusMessage: 'Temporary failure' }) }) : route.continue())
  try {
    await page.getByRole('link', { name: '文案设置', exact: true }).click()
    await expect(page.getByRole('button', { name: '保存网站文案' })).toBeDisabled({ timeout: 3000 })
    await expect(page.getByRole('alert')).toContainText('加载')
    blocked = false
    await page.getByRole('button', { name: '重新加载文案' }).click()
    await expect(page.getByLabel('首页引言', { exact: true })).toHaveValue('这段文字必须保留')
    await page.getByLabel('作者名称', { exact: true }).fill('安全修改')
    await page.getByRole('button', { name: '保存网站文案' }).click()
    await expect(page.locator('.admin-notices[role=status]')).toContainText('文案已保存')
    expect((await (await page.request.get('/api/admin/site-content')).json()).homeQuote).toBe('这段文字必须保留')
  } finally { await page.request.put('/api/admin/site-content', { data: original }) }
})

test('shares one first-visit identity across concurrent visible cards and refreshes', async ({ page, browser }) => {
  await login(page)
  const ids: string[] = []
  for (const body of ['并发访客检查A', '并发访客检查B']) {
    const result = await page.request.post('/api/admin/posts', { data: { title: '', body, topic: 'life', imageIds: [], status: 'published', visibility: 'public' } })
    ids.push((await result.json()).id)
  }
  const visitor = await browser.newContext({ viewport: { width: 1280, height: 1200 } }), front = await visitor.newPage()
  let release!: () => void, started = 0
  const barrier = new Promise<void>(resolve => { release = resolve })
  await front.route('**/api/public/posts/*/view', async route => { started++; if (started <= 2) { if (started === 2) release(); await barrier } await route.continue() })
  try {
    expect((await visitor.cookies()).some(cookie => cookie.name === 'journal_visitor')).toBe(false)
    await front.goto('/about')
    for (const id of ids) await expect(front.locator(`[data-post-id="${id}"] [data-post-views]`)).toHaveText('1 次浏览')
    await front.reload()
    await front.waitForTimeout(1800)
    for (const id of ids) expect((await (await page.request.get('/api/admin/posts/' + id)).json()).viewCount).toBe(1)
  } finally { release(); await visitor.close(); for (const id of ids) await page.request.delete('/api/admin/posts/' + id) }
})

test('waits until the about curtain has cleared before recording visible posts', async ({ page, browser }) => {
  await login(page)
  const result = await page.request.post('/api/admin/posts', { data: { title: '', body: '遮罩可见性检查', topic: 'life', imageIds: [], status: 'published', visibility: 'public' } })
  const id = (await result.json()).id
  const visitor = await browser.newContext({ viewport: { width: 1280, height: 1200 } }), front = await visitor.newPage()
  let requests = 0
  front.on('request', request => { if (request.url().includes(`/api/public/posts/${id}/view`)) requests++ })
  try {
    await front.goto('/')
    await expect(front.locator('html')).toHaveAttribute('data-app-ready', 'true')
    await front.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '关于我', exact: true }).click()
    await expect(front.locator(`[data-post-id="${id}"]`)).toBeVisible()
    await expect(front.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'revealing')
    await front.waitForTimeout(1200)
    expect(requests).toBe(0)
    await expect(front.locator('[data-route-curtain]')).toHaveAttribute('data-state', 'idle')
    await expect(front.locator(`[data-post-id="${id}"] [data-post-views]`)).toHaveText('1 次浏览')
  } finally { await visitor.close(); await page.request.delete('/api/admin/posts/' + id) }
})
