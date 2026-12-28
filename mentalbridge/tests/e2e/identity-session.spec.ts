import { expect, type BrowserContext, type Page } from '@playwright/test'

import { test } from './test-fixtures'

const identityFixtureUrl = 'http://127.0.0.1:3201'
const sessionCookieNames = new Set([
  'mentalbridge_access',
  'mentalbridge_refresh',
])

type FixtureState = Readonly<{
  loginCount: number
  accountCount: number
  refreshCount: number
  logoutCount: number
  logoutAllCount: number
  passwordChangeCount: number
  activeAccessSessionCount: number
  activeRefreshSessionCount: number
}>

async function resetFixture(
  request: import('@playwright/test').APIRequestContext,
) {
  const response = await request.post(`${identityFixtureUrl}/__test/reset`)
  expect(response.status()).toBe(204)
}

async function fixtureState(
  request: import('@playwright/test').APIRequestContext,
) {
  const response = await request.get(`${identityFixtureUrl}/__test/state`)
  expect(response.ok()).toBe(true)
  return (await response.json()) as FixtureState
}

async function login(page: Page, email: string, expectedPath: RegExp) {
  const loginResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/identity/login') &&
      response.request().method() === 'POST',
  )

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill('synthetic-e2e-password')
  await page.getByRole('button', { name: 'Đăng nhập' }).click()

  const loginResponse = await loginResponsePromise
  expect(loginResponse.status()).toBe(200)
  expect(await loginResponse.json()).toEqual({ authenticated: true })
  await expect(page).toHaveURL(expectedPath)
}

async function expectProtectedSession(context: BrowserContext, page: Page) {
  const cookies = await context.cookies()
  const sessionCookies = cookies.filter((cookie) =>
    sessionCookieNames.has(cookie.name),
  )

  expect(sessionCookies).toHaveLength(2)
  expect(sessionCookies.every((cookie) => cookie.httpOnly)).toBe(true)
  expect(sessionCookies.every((cookie) => cookie.secure)).toBe(true)
  expect(sessionCookies.every((cookie) => cookie.sameSite === 'Lax')).toBe(true)
  expect(sessionCookies.every((cookie) => cookie.path === '/')).toBe(true)

  const browserState = await page.evaluate(() => ({
    documentCookie: document.cookie,
    localStorage: Object.entries(localStorage),
    sessionStorage: Object.entries(sessionStorage),
    url: window.location.href,
  }))

  expect(browserState.documentCookie).not.toContain('mentalbridge_')
  expect(JSON.stringify(browserState.localStorage)).not.toMatch(
    /access|refresh/i,
  )
  expect(JSON.stringify(browserState.sessionStorage)).not.toMatch(
    /access|refresh/i,
  )
  expect(browserState.url).not.toMatch(/access|refresh|token/i)
}

async function expectSessionCleared(context: BrowserContext) {
  const cookies = await context.cookies()
  expect(
    cookies.filter((cookie) => sessionCookieNames.has(cookie.name)),
  ).toEqual([])
}

test.describe('Identity session delivery', () => {
  test.skip(
    process.env.E2E_RUNTIME === 'live-cross-stack',
    'Fixture E2E is not run against the live cross-stack environment.',
  )
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ request }) => {
    await resetFixture(request)
  })

  test('keeps the specialist registration choice on the Google entry point', async ({
    page,
  }) => {
    await page.goto('/register')
    const google = page.getByRole('link', { name: 'Tiếp tục với Google' })
    await expect(google).toHaveAttribute(
      'href',
      '/api/identity/google/start?actorType=USER',
    )
    await page.getByRole('radio', { name: /chuyên gia/i }).check()
    await expect(google).toHaveAttribute(
      'href',
      '/api/identity/google/start?actorType=SPECIALIST',
    )

    await page.goto('/login')
    await expect(
      page.getByRole('link', { name: 'Tiếp tục với Google' }),
    ).toHaveAttribute('href', '/api/identity/google/start')
  })

  test('logs in a USER, enforces role authorization, and logs out locally and upstream', async ({
    context,
    page,
    request,
  }) => {
    await login(page, 'user@example.com', /\/dashboard$/)
    await expectProtectedSession(context, page)

    await page.goto('/admin/dashboard')
    await expect(page).toHaveURL(/\/dashboard$/)

    await page
      .getByRole('button', { name: 'Mở menu tài khoản', exact: true })
      .click()
    await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expectSessionCleared(context)

    const state = await fixtureState(request)
    expect(state.loginCount).toBe(1)
    expect(state.logoutCount).toBe(1)
    expect(state.logoutAllCount).toBe(0)
    expect(state.activeAccessSessionCount).toBe(0)
    expect(state.activeRefreshSessionCount).toBe(0)
  })

  test('rotates an expired access session before protected navigation', async ({
    context,
    page,
    request,
  }) => {
    await login(page, 'refresh@example.com', /\/dashboard$/)
    await expectProtectedSession(context, page)

    const state = await fixtureState(request)
    expect(state.loginCount).toBe(1)
    expect(state.refreshCount).toBe(1)
    expect(state.accountCount).toBeGreaterThanOrEqual(2)
    expect(state.activeAccessSessionCount).toBe(1)
    expect(state.activeRefreshSessionCount).toBe(1)
  })

  test('renews the session on a page load after the access cookie expired', async ({
    context,
    page,
    request,
  }) => {
    await login(page, 'user@example.com', /\/dashboard$/)
    await context.clearCookies({ name: 'mentalbridge_access' })

    await page.goto('/profile?tab=security')
    await expect(page).toHaveURL(/\/profile\?tab=security&renewed=\d+$/)
    await expectProtectedSession(context, page)

    const state = await fixtureState(request)
    expect(state.refreshCount).toBe(1)
    expect(state.activeRefreshSessionCount).toBe(1)
  })

  test('routes a SPECIALIST from the confirmed backend role and logs out all sessions', async ({
    context,
    page,
    request,
  }) => {
    await login(page, 'specialist@example.com', /\/specialist\/dashboard$/)
    await expectProtectedSession(context, page)

    await page
      .getByRole('button', { name: 'Mở menu tài khoản chuyên gia' })
      .click()
    await page
      .getByRole('menuitem', { name: 'Đăng xuất mọi thiết bị', exact: true })
      .click()
    await expect(page).toHaveURL(/\/login$/)
    await expectSessionCleared(context)

    const state = await fixtureState(request)
    expect(state.loginCount).toBe(1)
    expect(state.logoutCount).toBe(0)
    expect(state.logoutAllCount).toBe(1)
    expect(state.activeAccessSessionCount).toBe(0)
    expect(state.activeRefreshSessionCount).toBe(0)
  })

  test('changes the current password and clears every local session credential', async ({
    context,
    page,
    request,
  }) => {
    await login(page, 'user@example.com', /\/dashboard$/)
    await page.goto('/profile')

    await page
      .getByLabel('Mật khẩu hiện tại', { exact: true })
      .fill('synthetic-e2e-password')
    await page
      .getByLabel('Mật khẩu mới', { exact: true })
      .fill('a sufficiently long password')
    await page
      .getByLabel('Xác nhận mật khẩu mới', { exact: true })
      .fill('a sufficiently long password')
    const passwordResponsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/identity/password') &&
        response.request().method() === 'PUT',
    )
    await page
      .getByRole('button', { name: /đổi mật khẩu và đăng xuất/i })
      .click()

    const passwordResponse = await passwordResponsePromise
    expect(passwordResponse.status(), await passwordResponse.text()).toBe(204)

    await expect(page).toHaveURL(/\/login\?credential=changed$/)
    await expect(
      page.getByRole('status').filter({ hasText: 'Mật khẩu đã được thay đổi' }),
    ).toBeVisible()
    await expectSessionCleared(context)

    const state = await fixtureState(request)
    expect(state.passwordChangeCount).toBe(1)
    expect(state.activeAccessSessionCount).toBe(0)
    expect(state.activeRefreshSessionCount).toBe(0)
  })
})
