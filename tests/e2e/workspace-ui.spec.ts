import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { resolve } from 'node:path'
import { createWorkspaceLogin } from './helpers/workspace-login'

const login = createWorkspaceLogin()
test.use({actionTimeout:15000})

test('notices pause for the keyboard and still dismiss after a paused message is replaced', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await login(page)
  const order = page.getByRole('group', { name: '摄影集排序' })
  await page.route('**/api/admin/settings', route => route.fulfill({ json: {} }))
  await order.locator('[aria-pressed=false]').first().click()
  const toast = page.locator('.admin-toast')
  await expect(toast).toHaveAttribute('data-tone', 'success')
  await expect(toast).toHaveAttribute('data-counting', 'true')
  const close = toast.getByRole('button', { name: '关闭提示' })
  await close.focus()
  await expect(toast).toHaveAttribute('data-counting', 'false')
  await expect(toast.locator('.notice-timer')).toHaveCSS('animation-play-state', 'paused')
  await page.route('**/api/admin/settings', route => route.fulfill({ status: 503, json: {} }))
  await order.locator('[aria-pressed=false]').first().evaluate(button => (button as HTMLButtonElement).click())
  await expect(toast).toHaveAttribute('data-tone', 'error')
  await expect(toast).toHaveAttribute('data-counting', 'true')
  await expect(toast).toContainText('排序未保存')
  await close.click()
  await expect(toast).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await order.locator('[aria-pressed=false]').first().click()
  await expect(toast).toHaveAttribute('data-counting', 'true')
  expect(await toast.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0)
  expect(await toast.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true)
  await expect(toast).toHaveCount(0, { timeout: 6500 })
})

test('restores each workspace section on the first frame without refetching lists or photos', async ({ page, isMobile }) => {
  const photos = Array.from({ length: 40 }, (_, index) => ({
    id: 'cache-' + index, title: '照片 ' + index, status: 'draft', processingStatus: 'ready',
    image: { src: '/preview-' + index + '.svg', width: 600, height: 400, alt: '预览' }
  }))
  await page.route('**/preview-*.svg', route => route.fulfill({
    contentType: 'image/svg+xml', headers: { 'Cache-Control': 'no-store' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"/>'
  }))
  await page.route('**/api/admin/photos', route => route.fulfill({ json: photos }))
  const navigation = page.getByRole('navigation', { name: '管理导航' })
  const open = (name: string) => {
    const link = navigation.getByRole('link', { name, exact: true })
    // The mobile header scrolls away. A Playwright click would scroll to the
    // top before navigation and replace the very offset we're testing.
    return isMobile ? link.dispatchEvent('click') : link.click()
  }
  const scroll = (top: number) => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), top)
  const position = () => page.evaluate(() => window.scrollY)
  const posts = Array.from({ length: 32 }, (_, index) => ({
    id: `scroll-post-${index}`, title: `动态 ${index + 1}`, body: '用来验证工作台浏览位置的动态',
    images: [], status: 'draft', visibility: 'private', topic: 'life', viewCount: 0
  }))
  const categories = Array.from({ length: 30 }, (_, index) => ({
    slug: `scroll-category-${index}`, name: `分类 ${index + 1}`, active: true, position: index
  }))
  await page.route('**/api/admin/posts', route => route.fulfill({ json: posts }))
  await page.route('**/api/admin/categories', route => route.fulfill({ json: categories }))
  // Log in through the form so the browser, not SSR, fetches the routed fixtures.
  await createWorkspaceLogin()(page)
  await expect(page.locator('.admin-photo-card')).toHaveCount(photos.length)
  await page.getByRole('button', { name: '草稿', exact: true }).click()
  await scroll(1310)
  const image = page.locator('[data-admin-photo-id="cache-6"] img')
  await expect(image).toHaveJSProperty('complete', true)
  const original = await image.elementHandle()
  await open('动态')
  await expect(page.locator('.admin-moment-item')).toHaveCount(posts.length)
  await scroll(1430)
  await open('分类')
  await expect(page.locator('.admin-category-row')).toHaveCount(categories.length)
  expect(await position()).toBe(0)
  await scroll(875)
  await open('文案设置')
  const quote = page.getByLabel('首页引言', { exact: true })
  await expect(quote).toBeEnabled()
  await quote.fill('切换栏目时保留未提交的输入')
  await scroll(420)
  const settingsY = await position()
  const requests: string[] = []
  page.on('request', req => {
    const path = new URL(req.url()).pathname
    if (/^\/api\/admin\/(photos|posts|categories|site-content|settings)$|^\/preview-6\.svg$/.test(path)) requests.push(path)
  })
  for (const [name, selector, expected] of [
    ['照片', '.admin-stats', 1310], ['动态', '.admin-moment-list', 1430],
    ['分类', '.admin-category-new', 875], ['文案设置', '.admin-copy-editor', settingsY]
  ] as const) {
    await page.evaluate(selector => {
      const frames: number[] = []
      Object.assign(window, { adminFrames: frames })
      const sample = () => {
        if (document.querySelector(selector)) frames.push(document.querySelector('[data-skeleton]') ? -1 : scrollY)
        if (frames.length < 5) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }, selector)
    await open(name)
    const frames = () => page.evaluate(() => (window as Window & { adminFrames: number[] }).adminFrames)
    await expect.poll(async () => (await frames()).length).toBe(5)
    expect(await frames()).toEqual(Array(5).fill(expected))
    if (name === '照片') {
      await expect(page.getByRole('button', { name: '草稿', exact: true })).toHaveAttribute('aria-pressed', 'true')
      expect(await original!.evaluate(node => node.isConnected)).toBe(true)
    }
  }
  await expect(quote).toHaveValue('切换栏目时保留未提交的输入')
  expect(requests).toEqual([])
})

test('plays the about rider and duration selected in admin site settings', async ({ baseURL, browser, page }) => {
  await login(page)
  const api = page.request
  const original = await (await api.get('/api/admin/site-content')).json()
  const front = await browser.newPage({ baseURL, reducedMotion: 'no-preference' })
  try {
    await page.getByRole('link', { name: '文案设置', exact: true }).click()
    const picker = page.getByRole('combobox', { name: '转场动画', exact: true })
    const overlay = front.locator('[data-route-curtain]')
    for (const { variant, route, duration } of [
      { variant: 'pelican-fast', route: '/', duration: 1300 },
      { variant: 'pelican', route: '/', duration: 1700 },
      { variant: 'cyclist', route: '/gallery', duration: 2200 },
    ]) {
      await picker.selectOption(variant)
      const saved = page.waitForResponse(response => response.url().endsWith('/api/admin/site-content') && response.request().method() === 'PUT')
      await page.getByRole('button', { name: '保存网站文案', exact: true }).click()
      expect(await (await saved).json()).toMatchObject({ aboutRideVariant: variant })

      await front.goto(route)
      await expect(front.locator('html')).toHaveAttribute('data-app-ready', 'true')
      await front.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '关于我', exact: true }).click()
      await expect(overlay).toHaveAttribute('data-state', 'revealing')
      const scene = overlay.locator(`[data-ride-variant="${variant}"]`)
      await expect(scene).toBeVisible()
      await expect.poll(() => scene.locator('.cycling-rider').evaluate(element =>
        element.getAnimations().map(animation => animation.effect?.getTiming().duration)
      )).toContain(duration)
      await expect(overlay).toHaveAttribute('data-state', 'idle')
      await expect(front.getByRole('heading', { name: '关于我', exact: true })).toBeVisible()
    }
    await page.reload()
    await expect(picker).toHaveValue('cyclist')
  } finally {
    await front.close()
    await api.put('/api/admin/site-content', { data: { aboutRideVariant: original.aboutRideVariant } })
  }
})

test('keeps filters vertically fixed when scrolling over the liquid selector', async ({ page }) => {
  await login(page)
  const bar = page.getByRole('group', { name: '按发布状态筛选' })
  await expect(bar).toBeVisible()
  const offset = () => bar.evaluate(element => {
    element.scrollTop = 100
    const tab = element.querySelector('button')!.getBoundingClientRect()
    const group = element.getBoundingClientRect()
    return Math.abs(tab.top + tab.height / 2 - group.top - group.height / 2)
  })
  expect(await offset()).toBeLessThan(1)
  await bar.getByRole('button', { name: '草稿' }).click()
  expect(await offset()).toBeLessThan(1)
})

test('category picker uses the journal palette and retains native keyboard selection', async ({ page }) => {
  await login(page)
  const picker = page.getByRole('combobox', { name: '统一分类' })
  await expect(picker.locator('option').nth(1)).toBeAttached()
  await page.emulateMedia({colorScheme: 'dark'})
  const supported = await page.evaluate(() => CSS.supports('appearance', 'base-select'))
  if (supported) {
    await expect(picker).toHaveCSS('appearance', 'base-select')
    await picker.click()
    await expect(page.locator('select:open')).toBeVisible()
    const panel = await picker.evaluate(element => {
      const style = getComputedStyle(element, '::picker(select)')
      return [parseFloat(style.borderRadius), style.backgroundColor, getComputedStyle(element).backgroundColor]
    })
    expect(panel[0]).toBeGreaterThanOrEqual(14)
    expect(panel[1]).not.toBe('rgba(0, 0, 0, 0)')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.locator('select:open')).toHaveCount(0)
  } else {
    await picker.selectOption({ index: 1 })
  }
  await expect(picker).toHaveValue(await picker.locator('option').nth(1).getAttribute('value') || '')
})

test('saves the homepage quote scale and applies it on desktop and mobile', async ({ baseURL, browser, page }) => {
  await login(page)
  const api = page.request
  const original = await (await api.get('/api/admin/site-content')).json()
  const front = await browser.newPage({ baseURL, reducedMotion: 'reduce' })
  const viewports = [{ width: 1280, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 620 }]
  const measuredSize = async (viewport: typeof viewports[number]) => {
    await front.setViewportSize(viewport)
    await front.goto('/')
    return front.locator('#gallery-invitation-title').evaluate(element => parseFloat(getComputedStyle(element).fontSize))
  }
  try {
    expect((await api.put('/api/admin/site-content', { data: { homeQuoteSize: 100 } })).ok()).toBe(true)
    const baseline: number[] = []
    for (const viewport of viewports) baseline.push(await measuredSize(viewport))

    await page.getByRole('link', { name: '文案设置', exact: true }).click()
    const size = page.getByRole('combobox', { name: '首页引言字号', exact: true })
    await expect(size).toHaveValue('100')
    const ornament = page.locator('.quote-preview-body .journal-sky svg').first()
    expect((await ornament.boundingBox())!.width).toBeGreaterThan(30)
    await size.selectOption('120')
    await page.getByRole('button', { name: '保存网站文案', exact: true }).click()
    await expect(page.locator('.admin-toast')).toContainText('文案已保存')
    await page.reload()
    await expect(size).toHaveValue('120')
    for (const [index, viewport] of viewports.entries()) {
      expect((await measuredSize(viewport)) / baseline[index]!).toBeCloseTo(1.2, 2)
    }
  } finally {
    await front.close()
    await api.put('/api/admin/site-content', { data: original })
  }
})

test('persists author identity and topics, returns after publishing, and scrolls only the desktop feed', async ({page,browser}) => {
  test.setTimeout(180000)
  await login(page)
  const api=page.request, ids:string[]=[]
  const title='独立滚动的一天 '+Date.now()
  const label='沿途观察与旅行生活记录'
  const original=await (await api.get('/api/admin/site-content')).json()
  const visitor=await browser.newContext({viewport:{width:1236,height:1244}}), front=await visitor.newPage()
  try {
    expect((await visitor.request.get('/api/admin/post-topics')).status()).toBe(401)
    expect((await visitor.request.post('/api/admin/profile-avatar',{data:Buffer.from('x')})).status()).toBe(401)
    await page.getByRole('link',{name:'文案设置',exact:true}).click()
    await page.getByLabel('作者名称',{exact:true}).fill('骑车的记录者')
    const avatar=await sharp({create:{width:300,height:400,channels:3,background:'#709080'}}).jpeg().toBuffer()
    await page.getByLabel('上传作者头像',{exact:true}).setInputFiles({name:'avatar.jpg',mimeType:'image/jpeg',buffer:avatar})
    await expect(page.getByAltText('作者头像预览')).toHaveAttribute('src',/^data:image\/webp;base64,/)
    await page.getByRole('button',{name:'保存网站文案',exact:true}).click()
    const toast=page.locator('.admin-toast')
    await expect(toast).toContainText('文案已保存')
    await toast.hover()
    await page.waitForTimeout(2100)
    await expect(toast).toBeVisible()
    await page.mouse.move(0,400)
    await page.waitForTimeout(1200)
    await expect(toast).toBeVisible()
    await expect(toast).toBeHidden({timeout:3500})
    const saved=await (await api.get('/api/admin/site-content')).json()
    await page.reload()
    await expect(page.getByLabel('作者名称',{exact:true})).toHaveValue('骑车的记录者')
    await expect(page.getByAltText('作者头像预览')).toHaveAttribute('src',saved.authorAvatar)
    if(process.env.UI_VISUAL)await page.screenshot({path:resolve('.superpowers/sdd/2026-10-30-ui-workspace/settings.png')})
    await page.getByRole('link',{name:'动态',exact:true}).click()
    await page.getByRole('link',{name:'写一条动态',exact:true}).click()
    await page.getByRole('button',{name:'添加话题',exact:true}).click()
    await page.getByLabel('新话题名称',{exact:true}).fill(label)
    await page.getByRole('button',{name:'确认添加',exact:true}).click()
    await expect(page.getByLabel('话题',{exact:true})).not.toHaveValue('life')
    const topic=await page.getByLabel('话题',{exact:true}).inputValue()
    expect(topic).not.toBe('life')
    await page.getByLabel('标题（可选）',{exact:true}).fill(title)
    await page.getByLabel('正文',{exact:true}).fill('骑车经过熟悉的地方，也记下今天的心情。')
    if(process.env.UI_VISUAL)await page.screenshot({path:resolve('.superpowers/sdd/2026-10-30-ui-workspace/editor.png')})
    const publishing=page.waitForResponse(response=>response.url().endsWith('/api/admin/posts')&&response.request().method()==='POST')
    await page.getByRole('button',{name:'发布动态',exact:true}).click()
    const post=await (await publishing).json()
    ids.push(post.id)
    await expect(page).toHaveURL(/\/admin\/posts$/)
    await expect(page.locator('.admin-toast')).toContainText('动态已保存')
    await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible()
    expect(post.topic).toBe(topic)
    await page.goto('/admin/posts/'+post.id)
    await expect(page.getByLabel('话题',{exact:true})).toHaveValue(topic)
    for(let index=0;index<7;index++) {
      const result=await api.post('/api/admin/posts',{data:{title:'滚动检查'+index,body:'停留与出发之间的日常。'.repeat(24),topic:'life',imageIds:[],status:'published',visibility:'public'}})
      ids.push((await result.json()).id)
    }
    await front.goto('/about')
    await expect(front.locator('html')).toHaveAttribute('data-app-ready','true')
    await expect(front.locator('.profile-avatar img')).toHaveAttribute('src',saved.authorAvatar)
    await expect(front.locator('.about-profile__identity h2')).toHaveText('骑车的记录者')
    const first=front.locator('.moment-card').first()
    await expect(first.locator('time')).toContainText(/\d{2}:\d{2}/)
    await expect(first.locator('.moment-avatar img')).toHaveAttribute('src',saved.authorAvatar)
    const scroller=front.locator('.moments-feed__list'), profile=front.locator('.about-profile')
    const start=await profile.boundingBox(), before=await front.evaluate(()=>scrollY)
    await scroller.hover();await front.mouse.wheel(0,700)
    await front.waitForTimeout(80)
    const early=await scroller.evaluate(node=>node.scrollTop)
    await front.waitForTimeout(650)
    expect(await scroller.evaluate(node=>node.scrollTop),'independent scrolling retains the chosen smooth damping').toBeGreaterThan(early+30)
    await expect.poll(()=>scroller.evaluate(node=>node.scrollTop)).toBeGreaterThan(150)
    expect(await front.evaluate(()=>scrollY)).toBe(before)
    expect(Math.abs((await profile.boundingBox())!.y-start!.y)).toBeLessThan(1)
    const target=front.locator(`[data-post-id="${post.id}"]`)
    expect((await (await api.get('/api/admin/posts/'+post.id)).json()).viewCount).toBe(0)
    await scroller.focus()
    await target.scrollIntoViewIfNeeded()
    await expect(target).toBeInViewport()
    await expect(target).toContainText(label)
    await expect(target.locator('[data-post-views]')).toHaveText('1 次浏览')
    await front.getByRole('button',{name:'深色',exact:true}).click()
    await expect(target.locator('.moment-ornament--night')).toBeVisible()
    if(process.env.UI_VISUAL)await front.waitForTimeout(250)
    if(process.env.UI_VISUAL)await front.screenshot({path:resolve('.superpowers/sdd/2026-10-30-ui-workspace/about-dark.png')})
    await front.getByRole('button',{name:'浅色',exact:true}).click()
    await expect(target.locator('.moment-ornament--pond')).toBeVisible()
    if(process.env.UI_VISUAL)await front.waitForTimeout(250)
    if(process.env.UI_VISUAL)await front.screenshot({path:resolve('.superpowers/sdd/2026-10-30-ui-workspace/about-light.png')})
    await front.setViewportSize({width:2560,height:1440})
    await target.scrollIntoViewIfNeeded()
    expect((await front.locator('.about-page').boundingBox())!.width).toBeGreaterThanOrEqual(1800)
    expect(await front.evaluate(()=>document.documentElement.scrollHeight<=innerHeight)).toBe(true)
    if(process.env.UI_VISUAL)await front.screenshot({path:resolve('.superpowers/sdd/2026-10-30-ui-workspace/about-wide.png')})
    await front.setViewportSize({width:393,height:852})
    expect(await scroller.evaluate(node=>getComputedStyle(node).overflowY)).toBe('visible')
    expect(await front.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await target.scrollIntoViewIfNeeded()
    const topicFits=await target.locator('.moment-topic').evaluate(node=>{
      const bounds=node.getBoundingClientRect(), range=document.createRange()
      range.selectNodeContents(node)
      return [...range.getClientRects()].every(line=>line.left>=bounds.left-1&&line.right<=bounds.right+1&&line.bottom<=bounds.bottom+1)
    })
    expect(topicFits,'the complete custom topic must fit within its narrow badge').toBe(true)
    if(process.env.UI_VISUAL)await front.screenshot({path:resolve('.superpowers/sdd/2026-10-30-ui-workspace/about-mobile.png')})
  } finally {
    for(const id of ids) await api.delete('/api/admin/posts/'+id)
    await api.put('/api/admin/site-content',{data:original})
    await visitor.close()
  }
})
