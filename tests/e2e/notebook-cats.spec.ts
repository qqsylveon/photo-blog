import { expect, test, type Locator } from '@playwright/test'

test('the desktop feed starts alongside the profile below a shared heading row', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Small screens use a single scrolling page')
  await page.goto('/about')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  for (const [width, height] of [[1366, 768], [1707, 898], [2560, 1347]] as const) {
    await page.setViewportSize({ width, height })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const layout = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const list = box('.moments-feed__list')
        return {
          height: list.height / innerHeight,
          topDifference: Math.abs(list.top - box('.about-profile').top),
          clearance: list.top - box('.notebook-cats').bottom,
          overflow: document.documentElement.scrollWidth - innerWidth
        }
      })
      expect(layout.height, 'keep at least half the screen available for reading').toBeGreaterThan(.5)
      expect(layout.topDifference).toBeLessThanOrEqual(4)
      expect(layout.clearance).toBeGreaterThanOrEqual(0)
      expect(layout.overflow).toBeLessThanOrEqual(1)
    }
  }
})

async function portraits(scene: Locator) {
  return scene.locator('.cat-face').evaluateAll(faces => Object.fromEntries(faces.map(face => {
    const outline = face.querySelector('.outline')!
    return [face.getAttribute('data-coat'), {
      shape: outline.getAttribute('d'),
      texture: getComputedStyle(outline).fill,
      ink: getComputedStyle(outline).stroke
    }]
  })))
}

test('the notebook cats play on tap, settle and sleep in the same space at night', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
  await page.goto('/about')
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
  const pair = page.locator('.notebook-cats')
  const play = pair.getByRole('button')
  const sleep = pair.getByRole('img')
  const banter = play.getByText('老吴~~哦~内个内个内个~~', { exact: true })
  const hint = play.getByText('点一下试试？😄', { exact: true })
  await pair.scrollIntoViewIfNeeded()
  await expect(play).toBeVisible()
  await expect(banter).toBeVisible()
  await expect(hint).toBeVisible()
  expect(await hint.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
    el.getBoundingClientRect().top >= el.previousElementSibling!.getBoundingClientRect().bottom)).toBe(true)
  expect(await banter.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  const eyes = play.locator('.cat-eyes')
  await expect(eyes).toHaveCount(2)
  expect(await eyes.evaluateAll(nodes => nodes.flatMap(node => node.getAnimations({ subtree: true })).length)).toBe(0)
  const awake = await portraits(play)
  expect(awake.ginger.shape).not.toEqual(awake.tabby.shape)
  expect(awake.ginger.texture).not.toEqual(awake.tabby.texture)
  // Both cats arch above their heads. The tabby's near paw stays off the ground.
  const poses = await play.locator('.duel > .ginger, .duel > .tabby').evaluateAll(cats => cats.map(cat => {
    const body = cat.getBoundingClientRect()
    const eyes = cat.querySelector('.cat-eyes')!.getBoundingClientRect()
    const paw = cat.querySelector('.lifted-paw')?.getBoundingClientRect()
    return {
      gaze: (eyes.top + eyes.height / 2 - body.top) / body.height,
      clearance: paw ? (body.bottom - paw.bottom) / body.height : 0
    }
  }))
  expect(poses).toHaveLength(2)
  expect(poses.every(pose => pose.gaze > .4)).toBe(true)
  expect(poses[1]!.clearance).toBeGreaterThan(.04)
  const rect = await pair.boundingBox()
  expect(rect!.width).toBeGreaterThan(100)
  expect(await pair.evaluate(e => e.parentElement!.scrollWidth - e.parentElement!.clientWidth)).toBeLessThanOrEqual(1)
  await hint.click()
  await expect(pair.locator('.scuffle')).toBeVisible()
  await expect(hint).toHaveCSS('opacity', '0')
  await expect(banter).toHaveCSS('opacity', '0')
  await expect(pair.locator('.scuffle')).toHaveCount(0)
  await expect(banter).toHaveCSS('opacity', '1')
  await expect(hint).toHaveCSS('opacity', '1')
  await play.press('Enter')
  await expect(pair.locator('.scuffle')).toBeVisible()
  await page.locator('[data-theme-choice="dark"]').click()
  await expect(play).toBeHidden()
  await expect(hint).toBeHidden()
  await expect(sleep).toBeVisible()
  expect(await portraits(sleep)).toEqual(awake)
  expect(await pair.boundingBox()).toEqual(rect)
  expect(await sleep.locator('.bubble').count()).toBe(2)
  await expect.poll(() => sleep.locator('.bubble').first().evaluate(e => e.getAnimations().length)).toBeGreaterThan(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => pair.evaluate(e => e.getAnimations({ subtree: true }).length)).toBe(0)
  await page.locator('[data-theme-choice="light"]').click()
  await expect(play).toBeVisible()
  await expect(pair.locator('.scuffle')).toHaveCount(0)
})
