import { expect, test, type Locator } from '@playwright/test'
import sharp from 'sharp'
import { createWorkspaceLogin } from './helpers/workspace-login'

const login = createWorkspaceLogin()
test.use({actionTimeout:15000})

const wrappingText = '路过巷口时，雨刚刚停。沿着河岸一直往前走，看见晚霞映在湿漉漉的青石板上。'.repeat(4)

// Compare actual line starts, even when a narrow editor scales the finished preview.
async function readLayout(body: Locator) {
  return body.evaluate(async (element, sample) => {
    await document.fonts.ready
    const style = getComputedStyle(element)
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let node = walker.nextNode()
    while (node && !node.textContent?.includes(sample)) node = walker.nextNode()
    if (!node) throw new Error('Missing wrapping sample')
    const start = node.textContent!.indexOf(sample)
    const lineStarts = []
    const range = document.createRange()
    let previous = -Infinity
    for (let i = 0; i < sample.length; i++) {
      range.setStart(node, start + i)
      range.setEnd(node, start + i + 1)
      const top = range.getBoundingClientRect().top
      if (top - previous > 5) lineStarts.push(i)
      previous = top
    }
    return { width: style.width, font: style.fontFamily, size: style.fontSize, lineHeight: style.lineHeight, lineStarts }
  }, wrappingText)
}

test('keeps emoji and formatting in preview, a reopened draft and the public feed', async ({ page }) => {
  await login(page)
  await page.goto('/admin/posts/new')
  const field = page.getByRole('textbox', { name: '正文', exact: true })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await field.fill('花开了')
  await field.press('Control+a')
  await button('加粗').click()
  await expect(field.locator('strong')).toHaveText('花开了')
  await field.press('End')
  await field.press('Enter')
  await button('表情').click()
  await button('插入骑行').click()
  for (const name of ['黑脸', '苦笑', '笑哭', '苦涩']) {
    await button('表情').click()
    await button('插入' + name).click()
  }
  const mobile = '🌸 🚲 📷 👩🏽‍💻 👨‍👩‍👧‍👦 ❤️‍🔥 🏳️‍🌈 🇨🇳 1️⃣'
  await page.keyboard.insertText(' ' + mobile)
  await button('引用').click()
  const emoji = '🚴🏻‍♂️🌚😅😂🥲 ' + mobile
  await expect(field.locator('blockquote')).toContainText(emoji)
  await field.press('Shift+Enter')
  await page.keyboard.insertText(wrappingText)
  await button('预览').click()
  const preview = page.locator('.rich-editor__preview')
  await expect(preview.locator('strong').first()).toHaveText('花开了')
  await expect(preview.locator('blockquote')).toContainText(emoji)
  await button('保存草稿').click()
  await expect(page).toHaveURL(/\/admin\/posts\/[0-9a-f-]+$/)
  const id = new URL(page.url()).pathname.split('/').at(-1)!
  try {
    await page.reload()
    await expect(field.locator('blockquote')).toContainText(emoji)
    await expect(field.locator('strong').first()).toHaveText('花开了')
    await page.setViewportSize({ width: 375, height: 812 })
    await button('表情').click()
    await expect(button('插入相机')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await button('表情').click()
    await button('发布动态').click()
    await expect(page).toHaveURL(/\/admin\/posts$/)
    await page.goto('/about')
    const body = page.locator(`[data-post-id="${id}"] .moment-body`)
    await expect(body.locator('strong').first()).toHaveText('花开了')
    await expect(body.locator('blockquote')).toContainText(emoji)
    await expect(body.locator('blockquote br')).toHaveCount(1)

    const admin = await page.context().newPage()
    await admin.goto('/admin/posts/' + id)
    await expect(admin.getByRole('textbox', { name: '正文', exact: true })).toContainText(wrappingText)
    await admin.getByRole('button', { name: '预览', exact: true }).click()
    const draft = admin.locator('.rich-editor__preview .moment-body')
    for (const width of [375, 720, 800, 960, 1280, 1600]) {
      const size = { width, height: 880 }
      await Promise.all([page.setViewportSize(size), admin.setViewportSize(size)])
      const published = await readLayout(body)
      expect(published.lineStarts.length).toBeGreaterThan(1)
      await expect.poll(() => readLayout(draft), { message: `正文换行 @ ${width}px` }).toEqual(published)
      expect(await draft.evaluate(node => {
        const frame = node.closest('.rich-editor__preview')!.getBoundingClientRect()
        const text = node.getBoundingClientRect()
        return text.left >= frame.left - 1 && text.right <= frame.right + 1
          && document.documentElement.scrollWidth <= innerWidth
      })).toBe(true)
    }
    await admin.close()
  } finally {
    await page.request.delete('/api/admin/posts/' + id)
  }
})

test('matches public rich-text line starts in draft and published admin cards', async ({ page, browser }) => {
  await login(page)
  const bodyDoc = { type: 'doc', content: [{ type: 'blockquote', content: [{ type: 'paragraph', content: [
    { type: 'text', text: '晚霞 🌇', marks: [{ type: 'bold' }] },
    { type: 'hardBreak' },
    { type: 'text', text: wrappingText },
  ] }] }] }
  const data = { title: '', body: '', bodyDoc, topic: 'life', imageIds: [], visibility: 'public' }
  const ids: string[] = []
  const visitor = await browser.newContext()
  const publicPage = await visitor.newPage()
  try {
    for (const status of ['draft', 'published']) {
      const response = await page.request.post('/api/admin/posts', { data: { ...data, status } })
      expect(response.ok(), await response.text()).toBe(true)
      ids.push((await response.json()).id)
    }
    const [draftId, publishedId] = ids
    await Promise.all([page.goto('/admin/posts'), publicPage.goto('/about')])
    const draft = page.locator(`[data-post-id="${draftId}"]`)
    const published = page.locator(`[data-post-id="${publishedId}"]`)
    const publicBody = publicPage.locator(`[data-post-id="${publishedId}"] .moment-body`)
    await expect(draft).toHaveAttribute('data-audience', 'draft')
    await expect(draft.locator('blockquote strong')).toHaveText('晚霞 🌇')
    await expect(draft.locator('blockquote br')).toHaveCount(1)
    expect((await visitor.request.get(`/api/public/posts/${draftId}`)).status()).toBe(404)
    for (const width of [375, 800, 1280, 1600]) {
      const viewport = { width, height: 880 }
      await Promise.all([page.setViewportSize(viewport), publicPage.setViewportSize(viewport)])
      const publicLayout = await readLayout(publicBody)
      expect(publicLayout.lineStarts.length).toBeGreaterThan(1)
      for (const card of [draft, published]) {
        const body = card.locator('.moment-body')
        await expect.poll(() => readLayout(body), { message: `卡片正文换行 @ ${width}px` }).toEqual(publicLayout)
        expect(await body.evaluate(node => {
          const card = node.closest('article')!.getBoundingClientRect()
          const text = node.getBoundingClientRect()
          return text.left >= card.left && text.right <= card.right && text.bottom <= card.bottom
            && document.documentElement.scrollWidth <= innerWidth
        })).toBe(true)
      }
    }
  } finally {
    await visitor.close()
    for (const id of ids) await page.request.delete(`/api/admin/posts/${id}`)
  }
})

test('edits public copy and publishes independent moments with revocable private images', async ({ page, browser }) => {
  test.setTimeout(180000)
  await login(page)
  const api = page.request
  const initialGallery = await (await api.get('/api/public/gallery')).json()
  const originalCopy = await (await api.get('/api/admin/site-content')).json()
  const visitor = await browser.newContext()
  const publicPage = await visitor.newPage()
  try {
    expect((await visitor.request.get('/api/admin/posts')).status()).toBe(401)
    await page.getByRole('link', { name: '文案设置', exact: true }).click()
    await page.getByLabel('首页引言', { exact: true }).fill('留住今天，\n再看时回到当时。')
    await page.getByLabel('作者名称', { exact: true }).fill('一个记录者')
    await page.getByRole('button', { name: '保存网站文案' }).click()
    await expect(page.locator('.admin-notices[role=status]')).toContainText('文案已保存')
    await publicPage.goto('/')
    await expect(publicPage.getByRole('heading', { name: /留住今天/ })).toBeVisible()
    await page.getByRole('link', { name: '动态', exact: true }).click()
    await page.getByRole('link', { name: '写一条动态' }).click()
    await page.getByLabel('标题（可选）').fill('小镜头的一天')
    await page.getByLabel('正文', { exact: true }).fill('天气阴阴的，带相机出去走了走。\n<script>不会执行</script>')
    await page.getByLabel('话题').selectOption('gear')
    await page.getByLabel('可见范围').selectOption('private')
    const input = await sharp({ create: { width: 80, height: 120, channels: 3, background: '#749596' } }).jpeg().toBuffer()
    const second = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#97a485' } }).png().toBuffer()
    await page.getByLabel('添加动态图片').setInputFiles([{ name: 'notebook.jpg', mimeType: 'image/jpeg', buffer: input }, { name: 'second.png', mimeType: 'image/png', buffer: second }])
    await expect(page.locator('[data-post-upload]')).toHaveCount(2)
    await page.getByRole('button', { name: '保存私密动态', exact: true }).click()
    await expect(page).toHaveURL(/\/admin\/posts$/)
    const post = (await (await api.get('/api/admin/posts')).json()).find((post: any) => post.title === '小镜头的一天')
    expect(post.visibility).toBe('private')
    const ownerPage = await api.get('/admin/posts/' + post.id)
    expect(ownerPage.headers()['cache-control'] || '').toContain('no-store')
    const image = post.images[0].image.src
    expect((await visitor.request.get(image)).status()).toBe(404)
    expect((await visitor.request.get(`/media/${post.images[0].id}/${post.images[0].id}.original`)).status()).toBe(404)
    expect((await visitor.request.get('/api/public/posts/' + post.id)).status()).toBe(404)
    expect((await visitor.request.post('/api/public/posts/' + post.id + '/view')).status()).toBe(404)
    expect((await (await visitor.request.get('/api/public/posts')).json()).items.some((item: any) => item.id === post.id)).toBe(false)
    await page.goto('/admin/posts/'+post.id)
    await expect(page.locator('html')).toHaveAttribute('data-app-ready','true')
    await page.getByLabel('可见范围').selectOption('public')
    await page.getByRole('button', { name: '发布动态', exact: true }).click()
    await expect(page.locator('.admin-notices[role=status]')).toContainText('动态已保存')
    const media = await visitor.request.get(image)
    expect(media.status()).toBe(200)
    expect(media.headers()['cache-control']).toBe('private, no-cache, must-revalidate')
    const revalidated = await visitor.request.get(image, { headers: { 'if-none-match': media.headers().etag! } })
    expect(revalidated.status()).toBe(304)
    expect((await (await api.get('/api/public/gallery')).json()).items).toEqual(initialGallery.items)
    await publicPage.goto('/about')
    const card = publicPage.locator(`[data-post-id="${post.id}"]`)
    await expect(card).toContainText('天气阴阴的')
    await expect(card).toContainText('<script>不会执行</script>')
    await expect(card.locator('script')).toHaveCount(0)
    expect(await card.locator('.moment-body').evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(18)
    await card.scrollIntoViewIfNeeded()
    await expect(card.locator('[data-post-views]')).toContainText('1')
    await card.getByRole('button', { name: '查看第1张图片' }).click()
    await expect(publicPage.getByRole('dialog', { name: '动态图片' })).toBeVisible()
    await expect(publicPage.locator('[data-ambient-background]')).toHaveAttribute('data-running', 'false')
    await publicPage.keyboard.press('ArrowRight')
    await expect(publicPage.getByRole('dialog').getByRole('img')).toHaveAttribute('alt', '动态配图2')
    await publicPage.keyboard.press('Escape')
    await expect(publicPage.getByRole('dialog', { name: '动态图片' })).toHaveCount(0)
    await expect(publicPage.locator('[data-ambient-background]')).toHaveAttribute('data-running', 'true')
    await publicPage.reload()
    await card.scrollIntoViewIfNeeded()
    await expect(card.locator('[data-post-views]')).toContainText('1')
    await page.goto('/admin/posts/'+post.id)
    await expect(page.locator('html')).toHaveAttribute('data-app-ready','true')
    await page.getByLabel('可见范围').selectOption('private')
    await page.getByRole('button', { name: '保存私密动态', exact: true }).click()
    await expect(page.locator('.admin-notices[role=status]')).toContainText('动态已保存')
    expect((await visitor.request.get(image)).status()).toBe(404)
    await publicPage.reload()
    await expect(publicPage.locator(`[data-post-id="${post.id}"]`)).toHaveCount(0)
    expect((await (await api.get('/api/admin/posts/' + post.id)).json()).viewCount).toBe(1)
    await page.goto('/admin/posts/'+post.id)
    await expect(page.locator('html')).toHaveAttribute('data-app-ready','true')
    await expect(page.getByLabel('可见范围')).toHaveValue('private')
  } finally {
    await api.put('/api/admin/site-content', { data: originalCopy })
    await visitor.close()
  }
})
