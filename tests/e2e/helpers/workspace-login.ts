import { expect, type BrowserContext, type Page } from '@playwright/test'

// Reuse a real login within each spec until a test signs out. Only the admin cookie
// travels to subsequent pages, never client state, storage or visitor cookies.
export function createWorkspaceLogin() {
  let session: Awaited<ReturnType<BrowserContext['cookies']>> = []
  return async (page: Page) => {
    if (session.length) {
      await page.context().addCookies(session)
      await page.goto('/admin')
    } else {
      await page.goto('/admin/login')
    }
    if (new URL(page.url()).pathname === '/admin/login') {
      await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
      await page.getByLabel('用户名', { exact: true }).fill('local-e2e-owner')
      await page.getByLabel('密码', { exact: true }).fill('Only-for-isolated-tests-2026!')
      await page.getByRole('button', { name: /创建账号并进入|^登录$/ }).click()
    }
    await expect(page.getByRole('heading', { name: '照片管理', exact: true })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true')
    session = (await page.context().cookies()).filter(cookie => cookie.name === 'journal_admin')
  }
}
